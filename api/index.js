import { createClient } from '@supabase/supabase-js';
import { randomBytes, createHash, createHmac, createCipheriv, createDecipheriv, timingSafeEqual } from 'node:crypto';
import { schoolTemplates, teacherTemplates, directorNames, ureName, invitationEmail } from './data.js';

const json = (res, code, data) => res.status(code).json(data);
const text = value => String(value ?? '').trim();
const tokenHash = value => createHash('sha256').update(value).digest('hex');
const secret = () => process.env.SESSION_SECRET || '';
const safeEqual = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const sessionCookie = (req, name = 'esc_session') => (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(`${name}=`))?.slice(name.length + 1);
function signSession(payload) {
  const encoded = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400000 })).toString('base64url');
  return `${encoded}.${createHmac('sha256', secret()).update(encoded).digest('base64url')}`;
}
function readSession(req, name = 'esc_session') {
  const [encoded, signature] = (sessionCookie(req, name) || '').split('.');
  if (!encoded || !signature || !safeEqual(signature, createHmac('sha256', secret()).update(encoded).digest('base64url'))) return null;
  try { const data = JSON.parse(Buffer.from(encoded, 'base64url').toString()); return data.exp > Date.now() ? data : null; } catch { return null; }
}
function setCookie(req, res, value, name = 'esc_session') {
  const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL === '1';
  res.setHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${value ? 7 * 86400 : 0}${secure ? '; Secure' : ''}`);
}
const encryptionKey = () => createHash('sha256').update(process.env.TOKEN_ENCRYPTION_KEY || '').digest();
function encrypt(value) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const content = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]).toString('base64url');
}
function decrypt(value) {
  const data = Buffer.from(value, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString();
}
function database() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function checked(result) { if (result.error) throw result.error; return result.data; }
const baseUrl = () => (process.env.APP_URL || 'https://conectaescolasp.vercel.app').replace(/\/$/, '');
const inviteLink = participant => `${baseUrl()}/?convite=${encodeURIComponent(decrypt(participant.invite_ciphertext))}`;
const listLink = () => `${baseUrl()}/turma`;
const audit = (db, action, participant, cohort, actor) => db.from('audit_events').insert({ action, participant_id: participant || null, cohort_id: cohort || null, actor });
const publicParticipant = p => ({
  id: p.id, cohort_id: p.cohort_id, role: p.role, persona_name: p.persona_name,
  persona_data: p.persona_data, school_id: p.school_id, profile: p.profile,
  submitted_at: p.submitted_at, result_school_id: p.result_school_id,
});
async function loadActor(db, session, as) {
  const id = session.role === 'admin' ? as : session.id;
  if (!id) return null;
  const p = checked(await db.from('participants').select('*').eq('id', id).single());
  return p;
}
async function cohortState(db, cohortId) {
  const [cohort, schools, participants] = await Promise.all([
    db.from('cohorts').select('*').eq('id', cohortId).single(),
    db.from('schools').select('*').eq('cohort_id', cohortId).order('code'),
    db.from('participants').select('*').eq('cohort_id', cohortId).order('created_at'),
  ]);
  const members = checked(participants);
  const teacherIds = members.filter(x => x.role === 'teacher').map(x => x.id);
  const directorIds = members.filter(x => x.role === 'director').map(x => x.id);
  const [choices, decisions] = await Promise.all([
    teacherIds.length ? db.from('teacher_choices').select('teacher_id,school_id,priority').in('teacher_id', teacherIds) : Promise.resolve({ data: [] }),
    directorIds.length ? db.from('director_decisions').select('director_id,teacher_id,decision').in('director_id', directorIds) : Promise.resolve({ data: [] }),
  ]);
  return { cohort: checked(cohort), schools: checked(schools), participants: checked(participants),
    choices: checked(choices), decisions: checked(decisions) };
}
function validateProfile(p, profile, schoolIds, submit) {
  const allowed = [...(p.persona_data.subjects || []), ...(p.persona_data.related || [])];
  if (!Array.isArray(profile.subjects) || !profile.subjects.every(x => allowed.includes(x))) throw new Error('Disciplinas inválidas');
  if (!Array.isArray(schoolIds) || schoolIds.length > 20 || schoolIds.some(x => typeof x !== 'string')) throw new Error('Escolha de escolas inválida');
  if (text(profile.comment).length > 500) throw new Error('Apresentação acima de 500 caracteres');
  if (profile.photo && (!/^data:image\/(jpeg|png);base64,/.test(profile.photo) || profile.photo.length > 1000000)) throw new Error('Foto inválida');
  if (profile.photo_thumbnail && (!/^data:image\/(jpeg|png);base64,/.test(profile.photo_thumbnail) || profile.photo_thumbnail.length > 40000)) throw new Error('Miniatura de foto inválida');
  if (submit) {
    const url = new URL(profile.video);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) throw new Error('Informe um link válido do YouTube');
  }
  return { photo: profile.photo || '', photo_thumbnail: profile.photo_thumbnail || '', comment: text(profile.comment), video: text(profile.video), video_duration: text(profile.video_duration), subjects: profile.subjects };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) return json(res, 405, { error: 'Método inválido' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !secret() || !process.env.ADMIN_ACCESS_KEY || !process.env.TOKEN_ENCRYPTION_KEY) {
    return json(res, 503, { error: 'Banco e credenciais ainda não configurados.' });
  }
  const db = database();
  const body = req.body || {};
  const action = text(req.query.action || body.action || 'bootstrap');
  try {
    if (action === 'login') {
      const token = text(body.token);
      if (!token || token.length > 200) return json(res, 401, { error: 'Link inválido' });
      if (body.kind === 'admin') {
        if (!safeEqual(token, process.env.ADMIN_ACCESS_KEY)) return json(res, 401, { error: 'Acesso inválido' });
        setCookie(req, res, signSession({ role: 'admin' }), 'esc_admin');
        return json(res, 200, { role: 'admin' });
      }
      const p = checked(await db.from('participants').select('id,role').eq('invite_hash', tokenHash(token)).maybeSingle());
      if (!p) return json(res, 401, { error: 'Convite inválido ou substituído' });
      checked(await db.from('participants').update({ first_accessed_at: new Date().toISOString() }).eq('id', p.id).is('first_accessed_at', null));
      setCookie(req, res, signSession({ role: p.role, id: p.id }));
      return json(res, 200, { role: p.role });
    }
    if (action === 'public-list') {
      const cohort = checked(await db.from('cohorts').select('id,name,status').eq('status', 'active').maybeSingle());
      if (!cohort) return json(res, 404, { error: 'Nenhuma turma está ativa no momento.' });
      const members = checked(await db.from('participants').select('real_name,reference,role,invite_ciphertext,email_status,first_accessed_at').eq('cohort_id', cohort.id).order('real_name'));
      if (!members.some(p => p.email_status === 'sent')) return json(res, 403, { error: 'A lista será liberada após o primeiro convite enviado.' });
      return json(res, 200, { cohort: { name: cohort.name, status: cohort.status }, participants: members.map(p => ({ name: p.real_name, reference: p.reference, role: p.role, accessed: !!p.first_accessed_at, link: inviteLink(p) })) });
    }
    if (action === 'logout') { setCookie(req, res, '', req.query.mode === 'admin' ? 'esc_admin' : 'esc_session'); return json(res, 200, { ok: true }); }
    const adminSession = readSession(req, 'esc_admin');
    const legacyAdmin = readSession(req);
    const session = req.query.mode === 'admin' || req.query.as || body.as
      ? (adminSession?.role === 'admin' ? adminSession : legacyAdmin?.role === 'admin' ? legacyAdmin : null)
      : legacyAdmin || adminSession;
    if (!session) return json(res, 401, { error: 'Acesse pelo seu link individual' });
    if (action === 'bootstrap') {
      if (session.role === 'admin' && !req.query.as) {
        const cohorts = checked(await db.from('cohorts').select('*').order('created_at', { ascending: false }));
        const cohortId = text(req.query.cohort) || cohorts.find(c => c.status === 'active')?.id || cohorts[0]?.id;
        const data = cohortId ? await cohortState(db, cohortId) : null;
        return json(res, 200, { role: 'admin', cohorts, data: data && { ...data, publicListLink: listLink(cohortId),
          participants: data.participants.map(p => ({ ...publicParticipant(p), real_name: p.real_name, email: p.email, reference: p.reference,
            email_status: p.email_status, email_sent_at: p.email_sent_at, link: inviteLink(p) })) } });
      }
      const p = await loadActor(db, session, text(req.query.as));
      if (!p) return json(res, 404, { error: 'Participante não encontrado' });
      if (session.role === 'admin') await audit(db, 'admin_view_persona', p.id, p.cohort_id, 'admin');
      const cohort = checked(await db.from('cohorts').select('*').eq('id', p.cohort_id).single());
      if (p.role === 'teacher') {
        const [schoolsResult, directorsResult, choicesResult] = await Promise.all([
          db.from('schools').select('*').eq('cohort_id', p.cohort_id).order('code'),
          db.from('participants').select('school_id').eq('cohort_id', p.cohort_id).eq('role', 'director'),
          db.from('teacher_choices').select('school_id,priority').eq('teacher_id', p.id).order('priority'),
        ]);
        const availableSchoolIds = new Set(checked(directorsResult).map(x => x.school_id));
        const choices = checked(choicesResult);
        return json(res, 200, { role: p.role, adminActing: session.role === 'admin', hasAdminSession: adminSession?.role === 'admin', persona: publicParticipant(p),
          cohort, schools: checked(schoolsResult).filter(s => availableSchoolIds.has(s.id)), choices: choices.filter(x => availableSchoolIds.has(x.school_id)),
          unavailableChoices: choices.some(x => !availableSchoolIds.has(x.school_id)) });
      }
      const [schoolResult, choicesResult, decisionsResult] = await Promise.all([
        db.from('schools').select('*').eq('id', p.school_id).eq('cohort_id', p.cohort_id).single(),
        db.from('teacher_choices').select('teacher_id').eq('school_id', p.school_id),
        db.from('director_decisions').select('teacher_id,decision').eq('director_id', p.id),
      ]);
      const teacherIds = checked(choicesResult).map(x => x.teacher_id);
      const candidates = teacherIds.length ? checked(await db.rpc('director_candidates_summary', { p_director: p.id })) : [];
      return json(res, 200, { role: p.role, adminActing: session.role === 'admin', hasAdminSession: adminSession?.role === 'admin', persona: publicParticipant(p),
        cohort, school: checked(schoolResult), candidates: candidates.map(publicParticipant), decisions: checked(decisionsResult) });
    }
    if (action.startsWith('admin/')) {
      if (session.role !== 'admin') return json(res, 403, { error: 'Acesso restrito ao administrador' });
      if (action === 'admin/create-cohort') {
        const name = text(body.name), deadline = text(body.deadline);
        if (!name || name.length > 80 || !/^\d{2}\/\d{2}\/\d{4}$/.test(deadline)) throw new Error('Informe nome e prazo da turma');
        const cohort = checked(await db.from('cohorts').insert({ name, deadline_text: deadline, ure_name: ureName }).select('*').single());
        checked(await db.from('schools').insert(schoolTemplates.map(s => ({ ...s, cohort_id: cohort.id }))));
        await audit(db, 'create_cohort', null, cohort.id, 'admin');
        return json(res, 200, { cohort });
      }
      if (action === 'admin/add-participant') {
        const cohortId = text(body.cohortId), role = text(body.role), realName = text(body.realName), email = text(body.email).toLowerCase(), reference = text(body.reference);
        if (!['teacher', 'director'].includes(role) || !realName || realName.length > 120 || reference.length > 120 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('Informe nome, referência, e-mail e tipo válidos');
        const data = await cohortState(db, cohortId);
        if (data.cohort.status !== 'draft') throw new Error('O cadastro da turma já foi encerrado');
        const members = data.participants.filter(x => x.role === role);
        const limit = role === 'teacher' ? teacherTemplates.length : directorNames.length;
        if (members.length >= limit) throw new Error(`Limite de ${limit} personagens ${role === 'teacher' ? 'professores' : 'diretores'}`);
        const index = role === 'teacher'
          ? teacherTemplates.findIndex(t => !members.some(m => m.persona_name === t.name))
          : directorNames.findIndex(n => !members.some(m => m.persona_name === n));
        const persona = role === 'teacher' ? teacherTemplates[index] : null;
        const token = randomBytes(32).toString('base64url');
        const availableSchool = data.schools.find(s => !members.some(m => m.school_id === s.id));
        const row = { cohort_id: cohortId, role, real_name: realName, email: email || null, reference,
          persona_name: persona?.name || directorNames[index], persona_data: persona || {},
          school_id: role === 'director' ? availableSchool?.id : null,
          invite_hash: tokenHash(token), invite_ciphertext: encrypt(token),
          profile: role === 'teacher' ? { subjects: persona.subjects, comment: '', photo: '', video: '', video_duration: '' } : {},
        };
        const participant = checked(await db.from('participants').insert(row).select('id').single());
        await audit(db, 'add_participant', participant.id, cohortId, 'admin');
        return json(res, 200, { id: participant.id });
      }
      if (action === 'admin/remove-participant') {
        const p = checked(await db.from('participants').select('id,cohort_id').eq('id', body.participantId).single());
        const cohort = checked(await db.from('cohorts').select('status').eq('id', p.cohort_id).single());
        if (cohort.status !== 'draft') throw new Error('Só é possível remover antes da ativação');
        checked(await db.from('participants').delete().eq('id', p.id));
        await audit(db, 'remove_participant', null, p.cohort_id, 'admin');
        return json(res, 200, { ok: true });
      }
      if (action === 'admin/delete-cohort') {
        const cohortId = text(body.cohortId);
        checked(await db.rpc('delete_cohort', { p_cohort: cohortId }));
        return json(res, 200, { ok: true });
      }
      if (action === 'admin/preview' || action === 'admin/send') {
        const p = checked(await db.from('participants').select('*').eq('id', body.participantId).single());
        const cohort = checked(await db.from('cohorts').select('*').eq('id', p.cohort_id).single());
        const message = invitationEmail(p, cohort, inviteLink(p));
        if (action === 'admin/preview') return json(res, 200, { ...message, to: p.email });
        if (!p.email) return json(res, 400, { error: 'Este participante não possui e-mail cadastrado. Compartilhe o link individual.' });
        if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) return json(res, 503, { error: 'Brevo ainda não configurado na Vercel' });
        try {
          const response = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ sender: { name: 'Escola SP Conecta', email: process.env.BREVO_SENDER_EMAIL },
              to: [{ name: p.real_name, email: p.email }], subject: message.subject, htmlContent: message.html }),
          });
          const delivery = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(`Brevo HTTP ${response.status}: ${String(delivery.message || 'envio recusado').slice(0, 180)}`);
          checked(await db.from('participants').update({ email_status: 'sent', email_sent_at: new Date().toISOString() }).eq('id', p.id));
          await db.from('email_events').insert({ participant_id: p.id, status: 'sent', detail: String(delivery.messageId || '').slice(0, 300) });
          return json(res, 200, { ok: true });
        } catch (error) {
          await db.from('participants').update({ email_status: 'failed' }).eq('id', p.id);
          await db.from('email_events').insert({ participant_id: p.id, status: 'failed', detail: String(error.message).slice(0, 300) });
          return json(res, 502, { error: 'Falha no envio pelo Brevo. Confira a configuração e tente novamente.' });
        }
      }
      if (action === 'admin/activate') {
        const data = await cohortState(db, text(body.cohortId));
        if (data.cohort.status !== 'draft' || !data.participants.some(p => p.role === 'teacher') || !data.participants.some(p => p.role === 'director')) throw new Error('Cadastre professores e diretores antes de ativar');
        const anotherActive = checked(await db.from('cohorts').select('name').eq('status', 'active').maybeSingle());
        if (anotherActive) throw new Error(`A turma ${anotherActive.name} já está ativa. Classifique ou exclua essa turma antes de ativar outra.`);
        const updated = checked(await db.from('cohorts').update({ status: 'active', activated_at: new Date().toISOString() }).eq('id', data.cohort.id).eq('status', 'draft').select('id,status').maybeSingle());
        if (!updated || updated.status !== 'active') throw new Error('Não foi possível ativar a turma. Atualize o painel e tente novamente.');
        await audit(db, 'activate_cohort', null, data.cohort.id, 'admin');
        return json(res, 200, { ok: true });
      }
      if (action === 'admin/classify') {
        const cohortId = text(body.cohortId);
        checked(await db.rpc('classify_cohort', { p_cohort: cohortId }));
        await audit(db, 'classify_cohort', null, cohortId, 'admin');
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Ação desconhecida' });
    }
    const p = await loadActor(db, session, text(body.as));
    if (!p) return json(res, 404, { error: 'Participante não encontrado' });
    if (action === 'director/profile') {
      if (p.role !== 'director') return json(res, 403, { error: 'Acesso restrito ao diretor' });
      const teacherId = text(body.teacherId);
      const choice = checked(await db.from('teacher_choices').select('teacher_id').eq('school_id', p.school_id).eq('teacher_id', teacherId).maybeSingle());
      if (!choice) return json(res, 404, { error: 'Professor não encontrado para esta escola' });
      const teacher = checked(await db.from('participants').select('*').eq('id', teacherId).eq('cohort_id', p.cohort_id).eq('role', 'teacher').not('submitted_at', 'is', null).maybeSingle());
      if (!teacher) return json(res, 404, { error: 'Professor não encontrado para esta escola' });
      return json(res, 200, { candidate: publicParticipant(teacher) });
    }
    if (action === 'teacher/save') {
      if (p.role !== 'teacher') return json(res, 403, { error: 'Acesso restrito ao professor' });
      const profile = validateProfile(p, body.profile || {}, body.schoolIds || [], !!body.submit);
      const directors = checked(await db.from('participants').select('school_id').eq('cohort_id', p.cohort_id).eq('role', 'director'));
      const available = new Set(directors.map(x => x.school_id));
      if ((body.schoolIds || []).some(id => !available.has(id))) throw new Error('Escolha apenas escolas com diretor cadastrado na turma.');
      checked(await db.rpc('save_teacher_profile', { p_teacher: p.id, p_profile: profile, p_schools: body.schoolIds, p_submit: !!body.submit }));
      if (session.role === 'admin') await audit(db, 'admin_edit_teacher', p.id, p.cohort_id, 'admin');
      return json(res, 200, { ok: true });
    }
    if (action === 'director/decide') {
      if (p.role !== 'director') return json(res, 403, { error: 'Acesso restrito ao diretor' });
      checked(await db.rpc('set_director_decision', { p_director: p.id, p_teacher: text(body.teacherId), p_decision: text(body.decision) }));
      if (session.role === 'admin') await audit(db, 'admin_director_decision', p.id, p.cohort_id, 'admin');
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Ação desconhecida' });
  } catch (error) {
    const message = error.message || 'Erro inesperado';
    const code = /one_connection|já conectou um professor/.test(message) ? 409 : 400;
    return json(res, code, { error: message });
  }
}
