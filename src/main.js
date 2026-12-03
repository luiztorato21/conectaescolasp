import './style.css';
import './app.css';
import logo from '../Logo Escola SP Conecta.png';

const root = document.querySelector('#app');
const state = { data: null, page: '', error: '', notice: '', profile: null, schoolIds: [], candidate: '', cohort: '', preview: null, sending: false, schoolFilter: {}, candidateFilter: {}, teacherPreview: false };
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const btn = (label, action, cls = 'btn', disabled = false) => `<button type="button" class="${cls}" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const panel = content => `<section class="panel">${content}</section>`;
const date = value => value ? new Date(value).toLocaleString('pt-BR') : '—';
const today = () => new Date().toLocaleDateString('pt-BR');
const roleName = role => role === 'teacher' ? 'Professor' : 'Diretor';
const phaseName = phase => ({ draft: 'Em preparação', active: 'Dinâmica ativa', classified: 'Resultado divulgado' })[phase] || phase;
const acting = () => new URLSearchParams(location.search).get('as') || '';
const actorBody = body => acting() ? { ...body, as: acting() } : body;
const active = () => state.data?.cohort?.status === 'active';
const teacherLocked = () => !active();
const school = id => state.data.schools.find(x => x.id === id);
async function api(action, body, query = '') {
  const adminMode = location.pathname === '/admin' || acting();
  const response = await fetch(`/api?action=${encodeURIComponent(action)}${adminMode ? '&mode=admin' : ''}${query}`, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Erro de comunicação'), { status: response.status });
  return data;
}
function videoId(value) { try { const u = new URL(value); if (u.hostname === 'youtu.be') return u.pathname.slice(1); if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname)) return u.searchParams.get('v') || (u.pathname.startsWith('/shorts/') ? u.pathname.split('/')[2] : ''); } catch {} return ''; }
function validDuration(value) { const m = /^(\d{1,2}):([0-5]\d)$/.exec(value || ''); return !!m && Number(m[1]) * 60 + Number(m[2]) >= 1 && Number(m[1]) * 60 + Number(m[2]) <= 300; }
function errorOut(error) { state.error = error.message || String(error); render(); }
async function bootstrap() {
  const params = new URLSearchParams(location.search);
  const token = params.get('convite') || params.get('admin');
  try {
    if (token) { const admin = params.has('admin'); await api('login', { token, kind: admin ? 'admin' : 'participant' }); history.replaceState({}, '', admin ? '/admin' : '/participante'); }
    state.data = await api('bootstrap', undefined, `${state.cohort ? `&cohort=${encodeURIComponent(state.cohort)}` : ''}${acting() ? `&as=${encodeURIComponent(acting())}` : ''}`);
    if (state.data.role === 'teacher') { state.profile = { subjects: [], comment: '', photo: '', video: '', video_duration: '', ...(state.data.persona.profile || {}) }; state.schoolIds = [...state.data.choices].sort((a, b) => a.priority - b.priority).map(x => x.school_id); state.page ||= state.data.persona.submitted_at ? 'acompanhamento' : 'inicio'; }
    else if (state.data.role === 'director') {
      state.page ||= 'painel';
      if (state.page === 'perfil' && state.candidate) {
        const index = state.data.candidates.findIndex(p => p.id === state.candidate);
        if (index >= 0) state.data.candidates[index] = (await api('director/profile', actorBody({ teacherId: state.candidate }))).candidate;
      }
    }
    else if (!['admin', 'dashboard', 'dashboard-profile'].includes(state.page)) state.page = 'admin';
    state.error = '';
  } catch (error) { state.data = null; state.error = error.message; }
  render();
}
function shell(title, content, links = []) {
  const d = state.data, person = d.persona;
  return `<header class="app-top"><img src="${logo}" alt="Escola SP Conecta"><div>${person ? `${roleName(d.role)} fictício: <strong>${esc(person.persona_name)}</strong>` : '<strong>Administração das turmas</strong>'}${acting() || d.hasAdminSession ? btn('Voltar ao administrador', 'admin-home', 'btn secondary small') : ''}${btn('Sair', 'logout', 'btn secondary small')}</div></header><div class="app-layout"><aside class="app-side"><div class="menu-section">Escola SP Conecta</div>${links.map(([id, label]) => btn(label, `page:${id}`, `side-link ${state.page === id ? 'active' : ''}`)).join('')}<div class="app-side-note">${esc(d.cohort?.ure_name || 'Dinâmica com personagens fictícios')}</div></aside><main class="app-main"><div class="app-heading"><div><span class="eyebrow">${esc(d.cohort?.name || 'Painel de controle')}</span><h1>${esc(title)}</h1></div><span class="phase-pill">${d.cohort ? phaseName(d.cohort.status) : 'Administração'}</span></div>${state.error ? `<div class="notice error" role="alert">${esc(state.error)}</div>` : ''}${state.notice ? `<div class="notice success" role="status">${esc(state.notice)}</div>` : ''}${content}</main></div>`;
}
function render() {
  if (!state.data) { const isAdmin = location.pathname === '/admin'; root.innerHTML = `<div class="entry"><img src="${logo}" alt="Escola SP Conecta"><h1>${isAdmin ? 'Acesso do administrador' : 'Escola SP Conecta'}</h1><p>${isAdmin ? 'Informe seu código de administrador para acessar o painel neste computador.' : 'Dinâmica com personagens fictícios. Acesse pelo seu link individual.'}</p>${state.error && state.error !== 'Acesse pelo seu link individual' ? `<div class="notice error">${esc(state.error)}</div>` : ''}<form id="access-form"><label>${isAdmin ? 'Código de administrador' : 'Código de acesso'}<input name="token" ${isAdmin ? 'type="password"' : ''} required autocomplete="off" placeholder="${isAdmin ? 'Digite seu código de administrador' : 'Cole o código recebido'}"></label><button class="btn" type="submit">Entrar</button></form></div>`; return; }
  root.innerHTML = state.data.role === 'admin' ? adminPage() : state.data.role === 'teacher' ? teacherPage() : directorPage();
}

const teacherLinks = [['inicio', 'Início'], ['dados', 'Dados do personagem'], ['disciplinas', 'Disciplinas'], ['foto', 'Foto'], ['comentario', 'Apresentação'], ['video', 'Vídeo'], ['escolas', 'Escolas e prioridades'], ['revisao', 'Revisão e envio'], ['acompanhamento', 'Acompanhamento']];
const directorLinks = [['painel', 'Painel'], ['candidatos', 'Candidatos'], ['resultado', 'Resultado']];
const adminLinks = [['admin', 'Administração'], ['dashboard', 'Painel da dinâmica']];
function fields(items) { return `<div class="read-grid">${items.map(([label, value]) => `<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('')}</div>`; }
function teacherPage() {
  const person = state.data.persona, info = person.persona_data, profile = state.profile, selected = state.schoolIds.map(school).filter(Boolean);
  const result = school(person.result_school_id);
  let content;
  if (state.data.cohort.status === 'draft') content = panel('<h2>Turma em preparação</h2><p>Aguarde o administrador liberar a dinâmica.</p>');
  else if (state.page === 'inicio') content = panel(`<div class="welcome"><img src="${logo}" alt=""><div><h2>Olá, ${esc(person.persona_name)}</h2><p>Monte o perfil deste professor fictício, escolha escolas em ordem de prioridade e acompanhe o resultado.</p><p><strong>Situação:</strong> ${person.submitted_at ? 'Perfil enviado' : 'Perfil em preenchimento'}</p>${btn(person.submitted_at ? 'Ver acompanhamento' : 'Começar', `page:${person.submitted_at ? 'acompanhamento' : 'dados'}`)}</div></div>`);
  else if (state.page === 'dados') content = panel(`<h2>Dados do professor fictício</h2><div class="teacher-data-fields">${[['Nome', person.persona_name], ['CPF', info.cpf], ['RG', info.rg || 'Não informado'], ['DI', info.di], ['URE', state.data.cohort.ure_name], ['Escola', info.school || 'Não informada'], ['Categoria', info.category], ['Cargo', info.role], ['Idade', info.age], ['Início do exercício', info.start], ['PEI credenciado', info.pei ? 'Sim' : 'Não']].map(([label,value]) => `<div><strong>${esc(label)}:</strong><span>${esc(value)}</span></div>`).join('')}</div><div class="actions">${btn('Próximo: disciplinas →', 'page:disciplinas')}</div>`);
  else if (state.page === 'disciplinas') { const all = [...info.subjects, ...info.related]; content = panel(`<h2>Disciplinas que quero lecionar</h2><p>Selecione pelo menos uma disciplina compatível com a formação. As disciplinas habilitadas e correlatas aparecem abaixo.</p><div class="subject-legend">🟢 Habilitada &nbsp; 🔵 Correlata <strong id="subject-count">${profile.subjects.length} selecionadas</strong></div><div class="subject-options">${all.map(s => `<label><input type="checkbox" name="subject" value="${esc(s)}" ${profile.subjects.includes(s) ? 'checked' : ''} ${teacherLocked() ? 'disabled' : ''}><span>${esc(s)} <small>${info.subjects.includes(s) ? 'Habilitada' : 'Correlata'}</small></span></label>`).join('')}</div><div class="actions">${btn('Voltar', 'page:dados', 'btn secondary')}${btn('Salvar e continuar →', 'next:foto', 'btn', teacherLocked())}</div>`); }
  else if (state.page === 'foto') content = panel(`<h2>Foto do perfil</h2><p>Envie JPG ou PNG de até 5 MB. A foto será cortada em formato quadrado.</p><div class="photo-row"><div class="avatar large">${profile.photo ? `<img src="${profile.photo}" alt="Foto do personagem">` : esc(person.persona_name.split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><label class="upload-zone" for="photo-input"><strong>☁ Clique para escolher uma imagem</strong><span>JPG ou PNG, até 5 MB</span><input id="photo-input" type="file" accept="image/jpeg,image/png" ${teacherLocked() ? 'disabled' : ''}></label></div><div class="actions">${btn('Voltar', 'page:disciplinas', 'btn secondary')}${btn('Salvar e continuar →', 'next:comentario', 'btn', teacherLocked())}</div>`);
  else if (state.page === 'comentario') content = panel(`<h2>Apresentação</h2><p>Conte a prática do personagem para os diretores. Até 500 caracteres.</p><div class="teacher-content-grid"><div><textarea id="comment" maxlength="500" ${teacherLocked() ? 'readonly' : ''}>${esc(profile.comment)}</textarea><div class="character-count"><span id="comment-count">${profile.comment.length}</span>/500</div></div><aside class="teacher-hint"><strong>💡 Orientações para a apresentação</strong><p>Apresente sua experiência e suas práticas profissionais aos diretores.</p><p>Este texto aparece na seção Sobre do mini currículo.</p></aside></div><div class="actions">${btn('Voltar', 'page:foto', 'btn secondary')}${btn('Salvar e continuar →', 'next:video', 'btn', teacherLocked())}</div>`);
  else if (state.page === 'video') content = panel(`<h2>Vídeo de apresentação</h2><p>Informe o link de um vídeo do YouTube com duração de até 5:00.</p><div class="teacher-content-grid"><div><div class="form-grid"><label>Link do vídeo<input id="video" type="url" value="${esc(profile.video)}" ${teacherLocked() ? 'readonly' : ''} placeholder="Coloque o link aqui"></label></div><div id="video-preview" class="video-preview">${videoId(profile.video) ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId(profile.video))}" title="Prévia do vídeo" allowfullscreen></iframe>` : 'A prévia do vídeo aparece aqui'}</div></div><aside class="teacher-hint"><strong>☑ Requisitos do vídeo</strong><p>• Duração de até 5:00<br>• Visibilidade não listada<br>• Permitir incorporação<br>• Não usar transmissão ao vivo</p><small>Confira a duração do vídeo no YouTube.</small></aside></div><div class="actions">${btn('Voltar', 'page:comentario', 'btn secondary')}${btn('Salvar e continuar →', 'next:escolas', 'btn', teacherLocked())}</div>`);
  else if (state.page === 'escolas') content = teacherSchools();
  else if (state.page === 'revisao') content = panel(`<div class="review-summary"><p>Confira o mini currículo como o diretor verá. A lista de escolas e sua ordem de prioridade são visíveis somente para você.</p><p><strong>Escolas escolhidas:</strong> ${selected.length} de 20<br><strong>Disciplinas de interesse:</strong> ${esc(profile.subjects.join(', ') || 'Nenhuma selecionada')}<br><strong>Vídeo:</strong> ${profile.video ? 'Informado' : 'Não informado'}</p><div class="actions">${btn('← Voltar', 'page:escolas', 'btn secondary')}${btn('Ver mini currículo', 'scroll-profile', 'btn secondary')}${btn(person.submitted_at ? 'Perfil enviado' : 'Confirmar envio', 'teacher-submit', 'btn', teacherLocked() || !!person.submitted_at)}</div></div>`) + `<div id="teacher-profile-review">${profileCard({ ...person, profile }, false)}</div>` + panel(`<div class="review-schools-heading"><h3>Escolas escolhidas em ordem de prioridade</h3><span>🔒 Visível somente para você</span></div><ol class="review-schools">${selected.map((s, i) => `<li><b>${i + 1}</b><div><strong>${esc(s.name)}</strong><small>${esc(state.data.cohort.ure_name)} · ${esc(s.city)} · PEI: ${s.pei ? 'Sim' : 'Não'}</small></div>${i === 0 ? '<span>1ª opção</span>' : ''}</li>`).join('') || '<li>Nenhuma escola selecionada.</li>'}</ol>`);
  else content = panel(`<h2>Acompanhamento</h2>${state.data.cohort.status === 'classified' ? result ? `<div class="notice success"><h2>Escola definida automaticamente</h2><p><strong>${esc(result.name)}</strong> · ${esc(result.city)}</p><p>Esta foi sua prioridade nº ${state.schoolIds.indexOf(result.id) + 1} entre as escolas que conectaram com você.</p></div>` : '<div class="notice"><h2>Você será atendido(a) na URE</h2><p>Nenhuma das escolas escolhidas conectou com seu personagem nesta dinâmica.</p></div>' : `<p>${person.submitted_at ? 'Seu perfil foi enviado. Aguarde a classificação pelo administrador.' : 'Conclua e envie o perfil para participar.'}</p><span class="pill">Em análise</span>`}`);
  const titles = { inicio: 'Perfil do professor', dados: 'Dados do Professor', disciplinas: 'Disciplinas de Interesse', foto: 'Foto do Perfil', comentario: 'Apresentação', video: 'Vídeo de Apresentação', escolas: 'Escolha de Escolas', revisao: 'Revisão e Envio', acompanhamento: 'Acompanhamento' };
  return shell(titles[state.page] || 'Perfil do professor', content, teacherLinks);
}
function teacherSchools() {
  const f = state.schoolFilter, schools = state.data.schools;
  const filtered = schools.filter(s => (!f.city || s.city === f.city) && (!f.school || s.id === f.school));
  const cities = [...new Set(schools.map(s => s.city))];
  const schoolOptions = schools.filter(s => !f.city || s.city === f.city);
  return panel(`<h2>Escolha de escolas</h2><p>Selecione as escolas fictícias da ${esc(state.data.cohort.ure_name)} e ordene por prioridade. São exibidas apenas escolas com diretor cadastrado na turma.</p>${state.data.unavailableChoices ? '<div class="notice error">Uma escola escolhida anteriormente não possui diretor cadastrado e foi retirada da lista. Revise e salve suas escolhas.</div>' : ''}${!schools.length ? '<p>Nenhuma escola com diretor cadastrado está disponível nesta turma.</p>' : ''}<div class="teacher-school-filters"><label>URE<select id="school-ure"><option>${esc(state.data.cohort.ure_name)}</option></select></label><label>Município<select id="school-city"><option value="">Todos</option>${cities.map(city => `<option value="${esc(city)}" ${f.city === city ? 'selected' : ''}>${esc(city)}</option>`).join('')}</select></label><label>Escola<select id="school-name"><option value="">Todas</option>${schoolOptions.map(item => `<option value="${esc(item.id)}" ${f.school === item.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></label></div><div class="actions">${btn('Limpar', 'clear-school-filters', 'btn secondary')}${btn('Pesquisar', 'search-schools', 'btn')}</div><div class="table-wrap"><table><thead><tr><th>Código</th><th>Escola</th><th>URE</th><th>Município</th><th>PEI</th><th>Ação</th></tr></thead><tbody>${filtered.map(s => `<tr><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${esc(state.data.cohort.ure_name)}</td><td>${esc(s.city)}</td><td>${s.pei ? 'Sim' : 'Não'}</td><td>${btn(state.schoolIds.includes(s.id) ? 'Adicionada' : 'Adicionar', `school-add:${s.id}`, 'btn small', teacherLocked() || state.schoolIds.includes(s.id) || s.pei && !state.data.persona.persona_data.pei)}</td></tr>`).join('')}</tbody></table></div><h3>Minhas escolas em ordem de prioridade <span class="priority-count">${state.schoolIds.length} de 20 escolas</span></h3><p class="priority-notice">A posição 1 é sua maior prioridade. O diretor não vê esta lista nem a ordem das suas escolhas.</p><ol class="priority-list">${state.schoolIds.map((id, i) => { const s = school(id); return `<li><span><strong>${i + 1}. ${esc(s?.name || '')}</strong><small>${esc(s?.city || '')} · PEI: ${s?.pei ? 'Sim' : 'Não'}</small></span><span>${btn('↑', `school-up:${id}`, 'btn secondary small', teacherLocked() || i === 0)}${btn('↓', `school-down:${id}`, 'btn secondary small', teacherLocked() || i === state.schoolIds.length - 1)}${btn('Remover', `school-remove:${id}`, 'btn secondary small', teacherLocked())}</span></li>`; }).join('')}</ol><div class="actions">${btn('Voltar', 'page:video', 'btn secondary')}${btn('Salvar e revisar →', 'next:revisao', 'btn', teacherLocked())}</div>`);
}

function profileCard(p, showDiagnostic = true) {
  const data = p.persona_data, prof = p.profile;
  return `<div class="profile ${showDiagnostic ? 'director-profile' : ''}"><div class="profile-cover"><img class="profile-cover-logo" src="${logo}" alt="Escola SP Conecta"></div><section class="profile-intro"><div class="profile-avatar">${prof.photo ? `<img src="${prof.photo}" alt="Foto do professor">` : esc(p.persona_name.split(' ').map(x => x[0]).slice(0, 2).join(''))}</div><div class="profile-heading"><div><h2>${esc(p.persona_name)}</h2><p>${esc(data.role)}</p></div><div class="badges"><span class="badge ${esc(data.light)}">● Farol ${esc(data.light)}</span>${data.pei ? '<span class="badge blue">PEI credenciado</span>' : ''}</div></div><div class="chips"><span>Categoria ${esc(data.category)}</span><span>DI ${esc(data.di)}</span><span>${esc(data.age)} anos</span><span>Exercício desde ${esc(data.start)}</span><span>CPF ${esc(data.cpf)}</span></div></section><div class="profile-grid"><section class="profile-card"><h3>📊 Indicadores</h3><div class="profile-metrics"><div><b>${esc(data.score)}</b><span>Nota final</span></div><div><b>${esc(data.pss)}</b><span>Nota PSS</span></div></div></section><section class="profile-card"><h3>❝ Sobre</h3><p>${esc(prof.comment || 'Não informado')}</p></section><section class="profile-card full"><h3>▣ Vídeo de apresentação</h3>${videoId(prof.video) ? `<div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId(prof.video))}" title="Vídeo de apresentação" loading="lazy" allowfullscreen></iframe></div>` : '<p>Vídeo não informado.</p>'}</section><section class="profile-card"><h3>🎓 Formação</h3><p>Habilitadas</p><div class="tag-list">${(data.subjects || []).map(x => `<span class="tag main">${esc(x)}</span>`).join('')}</div><p>Correlatas</p><div class="tag-list">${(data.related || []).map(x => `<span class="tag">${esc(x)}</span>`).join('') || '—'}</div></section><section class="profile-card"><h3>▣ Disciplinas de interesse</h3><div class="tag-list">${(prof.subjects || []).map(x => `<span class="tag main">${esc(x)}</span>`).join('')}</div></section></div></div>`;
}
function directorPage() {
  const d = state.data, candidates = d.candidates || [];
  const connectedCount = d.decisions.filter(x => x.decision === 'connected').length;
  const decision = id => d.decisions.find(x => x.teacher_id === id)?.decision;
  const label = id => ({ connected: 'Conectado', not_connected: 'Não conectado' })[decision(id)] || 'Pendente';
  const actions = p => decision(p.id) === 'connected' ? '' : `<div class="decision-actions">${btn('👍 Conectar', `connect:${p.id}`, 'btn director-connect small', !active())}${btn('👎 Não conectar', `disconnect:${p.id}`, 'btn director-pass small', !active())}</div>`;
  let content;
  if (d.cohort.status === 'draft') content = panel('<h2>Turma em preparação</h2><p>Aguarde o administrador liberar a dinâmica.</p>');
  else if (state.page === 'painel') content = panel(`<div class="director-dashboard"><div class="director-school-select"><label>Escola: <select aria-label="Escola do diretor" disabled><option>${esc(d.school.code)} - ${esc(d.school.name)}</option></select></label></div><div class="director-school-heading"><span>Painel da escola</span><p><strong>${esc(d.school.code)} - ${esc(d.school.name)}</strong> <span>· ${esc(d.cohort.ure_name)}</span></p></div><div class="director-indicators"><div class="indicator-candidates"><b>${candidates.length}</b><span>♟ Candidatos</span></div><div class="indicator-connected"><b>${connectedCount}</b><span>👍 Conectados</span></div><div class="indicator-rejected"><b>${d.decisions.filter(x => x.decision === 'not_connected').length}</b><span>👎 Não conectados</span></div><div class="indicator-pending"><b>${candidates.filter(x => !decision(x.id)).length}</b><span>◷ Pendentes</span></div></div><div class="actions">${btn('Ver candidatos →', 'page:candidatos')}</div></div>`);
  else if (state.page === 'candidatos') {
    const f = state.candidateFilter;
    const filtered = candidates.filter(p => { const x = p.persona_data; return (!f.category || x.category === f.category) && (!f.light || x.light === f.light) && (!f.pei || String(x.pei) === f.pei) && (!f.decision || label(p.id) === f.decision); });
    content = panel(`<h2>Professores que escolheram sua escola</h2><div class="director-filters"><label>Escola:<select disabled aria-label="Escola do diretor"><option>${esc(d.school.code)} - ${esc(d.school.name)}</option></select></label><label>Categoria:<select id="candidate-category"><option value="">Todas</option>${['Efetivo', 'O', 'OFA'].map(x => `<option ${f.category === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Farol:<select id="candidate-light"><option value="">Todos</option>${['vermelho', 'amarelo'].map(x => `<option ${f.light === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>PEI:<select id="candidate-pei"><option value="">Todos</option><option value="true" ${f.pei === 'true' ? 'selected' : ''}>Sim</option><option value="false" ${f.pei === 'false' ? 'selected' : ''}>Não</option></select></label><label>Decisão:<select id="candidate-decision"><option value="">Todas</option>${['Pendente', 'Conectado', 'Não conectado'].map(x => `<option ${f.decision === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div><div class="actions">${btn('← Painel', 'page:painel', 'btn secondary')}${btn('Limpar', 'clear-candidates', 'btn secondary')}${btn('Pesquisar', 'filter-candidates', 'btn')}</div><div class="table-wrap"><table><thead><tr><th>Foto</th><th>Professor</th><th>Disciplinas</th><th>Categoria</th><th>Farol</th><th>PEI</th><th>Decisão</th><th>Ações</th></tr></thead><tbody>${filtered.map(p => `<tr><td><div class="candidate-avatar">${p.profile.photo ? `<img src="${esc(p.profile.photo)}" alt="Foto de ${esc(p.persona_name)}">` : esc(p.persona_name.split(' ').map(x => x[0]).slice(0, 2).join(''))}</div></td><td>${btn(esc(p.persona_name), `candidate:${p.id}`, 'text-link')}</td><td>${esc((p.profile.subjects || []).join(', '))}</td><td>${esc(p.persona_data.category)}</td><td><span class="light ${esc(p.persona_data.light)}"></span>${esc(p.persona_data.light)}</td><td>${p.persona_data.pei ? 'Sim' : 'Não'}</td><td>${label(p.id)}</td><td>${actions(p)}</td></tr>`).join('')}</tbody></table></div>`);
  } else if (state.page === 'perfil') {
    const p = candidates.find(x => x.id === state.candidate) || candidates[0];
    content = p ? profileCard(p) + panel(`<div class="profile-action-row"><strong>Decisão: ${label(p.id)}</strong>${actions(p)}${btn('Voltar à lista', 'page:candidatos', 'btn secondary')}</div>`) : panel('<p>Professor não encontrado.</p>');
  } else content = panel(`<h2>Resultado da escola</h2>${d.cohort.status === 'classified' ? `<div class="table-wrap"><table><thead><tr><th>Professor</th><th>Decisão</th><th>Resultado</th></tr></thead><tbody>${candidates.map(p => `<tr><td>${esc(p.persona_name)}</td><td>${label(p.id)}</td><td>${p.result_school_id === d.school.id ? 'Definido para esta escola' : p.result_school_id ? 'Definido para outra escola' : 'Será atendido na URE'}</td></tr>`).join('')}</tbody></table></div>` : '<p>O resultado aparecerá após a classificação pelo administrador.</p>'}`);
  return shell(state.page === 'perfil' ? 'Mini currículo' : state.page === 'painel' ? 'Painel do Diretor' : 'Visão do diretor', content, directorLinks);
}

function adminPage() {
  const d = state.data, data = d.data, cohorts = d.cohorts || [], participants = data?.participants || [];
  const teachers = participants.filter(x => x.role === 'teacher'), directors = participants.filter(x => x.role === 'director');
  const selected = data?.cohort;
  if (state.page === 'dashboard' && selected) return presentationPage(data, cohorts);
  if (state.page === 'dashboard-profile' && selected) {
    const teacher = teachers.find(p => p.id === state.candidate);
    return shell('Mini currículo', (teacher ? profileCard(teacher, false) : panel('<p>Professor não encontrado nesta turma.</p>')) + panel(`<div class="actions">${btn('← Voltar ao painel da dinâmica', 'page:dashboard', 'btn secondary')}</div>`), adminLinks);
  }
  const top = panel(`<div class="toolbar"><h2>Turmas</h2><span>Uma turma ativa por vez</span></div><label>Visualizar turma<select id="cohort-select"><option value="">Selecione</option>${cohorts.map(c => `<option value="${c.id}" ${selected?.id === c.id ? 'selected' : ''}>${esc(c.name)} — ${phaseName(c.status)}</option>`).join('')}</select></label><form id="create-cohort" class="form-grid"><label>Nova turma<input name="name" required maxlength="80" placeholder="Turma 1"></label><label>Prazo exibido no convite<input name="deadline" required pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}" value="${today()}"></label><button class="btn" type="submit">Criar turma</button></form>`);
  if (!selected) return shell('Painel do administrador', `<div class="admin-stack">${top}</div>`, adminLinks);
  const activeCohort = cohorts.find(c => c.status === 'active');
  const activationNote = selected.status === 'draft' ? (!teachers.length || !directors.length ? 'Para ativar, cadastre pelo menos um professor e um diretor nesta turma.' : activeCohort ? `A turma ${esc(activeCohort.name)} já está ativa. Encerre-a antes de ativar outra.` : 'Esta turma está em preparação. Clique em Ativar turma para liberar os acessos.') : selected.status === 'active' ? 'Esta turma está ativa e os links individuais estão liberados.' : 'A classificação desta turma já foi concluída.';
  const metrics = panel(`<div class="metrics admin-metrics"><div><b>${participants.length}</b><span>Participantes</span></div><div><b>${teachers.filter(x => x.submitted_at).length}/${teachers.length}</b><span>Perfis enviados</span></div><div><b>${new Set(data.decisions.filter(x => x.decision === 'connected').map(x => x.director_id)).size}</b><span>Diretores conectaram</span></div><div><b>${participants.filter(x => x.email_status === 'sent').length}/${participants.length}</b><span>Convites enviados</span></div></div><p><strong>${esc(selected.ure_name)}</strong> · ${esc(selected.name)} · Prazo do convite: ${esc(selected.deadline_text)}</p><p class="cohort-status-note"><strong>Situação: ${esc(phaseName(selected.status))}.</strong> ${activationNote}</p><div class="actions">${btn('Executar classificação', 'admin-classify', 'btn', selected.status !== 'active')}${btn('Ver painel de apresentação', 'page:dashboard', 'btn')}${btn('Ativar turma', 'admin-activate', 'btn', selected.status !== 'draft' || !teachers.length || !directors.length || !!activeCohort)}${btn('Excluir turma', 'admin-delete-cohort', 'btn danger')}${btn('Atualizar painel', 'refresh', 'btn secondary')}</div>`);
  const listAvailable = selected.status === 'active';
  const listPanel = panel(`<div class="toolbar"><div><h2>Links dos participantes</h2><p>Compartilhe a página da turma para quem não recebeu o convite.</p></div>${listAvailable ? btn('Copiar link da página', 'admin-copy-list', 'btn secondary') : ''}</div>${listAvailable ? `<p><a href="${esc(data.publicListLink)}" target="_blank" rel="noopener">${esc(data.publicListLink)}</a></p><p>Quem receber esse link poderá acessar os convites de todos os participantes da turma. Compartilhe somente com a turma.</p>` : `<p>Ative esta turma para exibir seus participantes na página.</p>`}`);
  const register = selected.status !== 'classified' ? panel(`<h2>Cadastrar participante</h2><p>Nome e e-mail reais são usados apenas para o convite. O personagem exibido na dinâmica é fictício.</p><form id="add-participant" class="form-grid three"><label>Nome do participante<input name="realName" required maxlength="120"></label><label>E-mail (opcional)<input name="email" type="email"></label><label>Referência / origem<input name="reference" maxlength="120" placeholder="URE ou outra referência"></label><label>Tipo<select name="role"><option value="teacher">Professor</option>${selected.status === 'draft' ? '<option value="director">Diretor</option>' : ''}</select></label><button class="btn" type="submit">Cadastrar</button></form>`) : '';
  const table = panel(`<div class="toolbar"><h2>Participantes e convites</h2>${btn(state.sending ? 'Enviando...' : 'Enviar para todos não enviados', 'admin-send-all', 'btn', state.sending || !participants.some(x => x.email && x.email_status !== 'sent'))}</div><div class="table-wrap"><table><thead><tr><th>Nome para contato</th><th>Referência / origem</th><th>E-mail</th><th>Personagem fictício</th><th>Tipo</th><th>Convite</th><th>Cadastro</th><th>Ações</th></tr></thead><tbody>${participants.map(p => `<tr><td>${esc(p.real_name)}</td><td>${esc(p.reference || "—")}</td><td>${esc(p.email || "—")}</td><td><strong>${esc(p.persona_name)}</strong>${p.role === 'director' ? `<small>${esc(data.schools.find(s => s.id === p.school_id)?.name || '')}</small>` : ''}</td><td>${roleName(p.role)}</td><td>${p.email_status === 'sent' ? `Enviado ${date(p.email_sent_at)}` : p.email_status === 'failed' ? 'Falhou' : p.email ? 'Não enviado' : 'Sem e-mail'}</td><td>${p.submitted_at ? `Concluído ${date(p.submitted_at)}` : p.role === 'teacher' ? 'Pendente' : 'Acesso liberado'}</td><td class="admin-actions">${btn('Ver e-mail', `admin-preview:${p.id}`, 'btn secondary small')}${btn('Enviar', `admin-send:${p.id}`, 'btn small', state.sending || !p.email)}${btn('Copiar link', `admin-copy:${p.id}`, 'btn secondary small')}${btn('Abrir personagem', `admin-open:${p.id}`, 'btn secondary small')}${selected.status === 'draft' ? btn('Remover', `admin-remove:${p.id}`, 'btn secondary small') : ''}</td></tr>`).join('')}</tbody></table></div>`);
  const preview = state.preview ? panel(`<div class="toolbar"><h2>Prévia do e-mail</h2>${btn('Fechar', 'preview-close', 'btn secondary small')}</div><p><strong>Para:</strong> ${esc(state.preview.to)}<br><strong>Assunto:</strong> ${esc(state.preview.subject)}</p><div class="email-preview">${state.preview.html}</div>`) : '';
  const detail = panel(`<h2>Acompanhamento da dinâmica</h2><div class="table-wrap"><table><thead><tr><th>Professor fictício</th><th>Perfil</th><th>Escolas escolhidas em prioridade</th><th>Decisões dos diretores</th></tr></thead><tbody>${teachers.map(p => { const choices = data.choices.filter(x => x.teacher_id === p.id).sort((a, b) => a.priority - b.priority); const decisions = data.decisions.filter(x => x.teacher_id === p.id); return `<tr><td>${esc(p.persona_name)}</td><td>${p.submitted_at ? 'Enviado' : 'Pendente'}</td><td>${choices.map(x => `${x.priority}. ${esc(data.schools.find(s => s.id === x.school_id)?.name || '')}`).join('<br>') || '—'}</td><td>${decisions.map(x => { const director = directors.find(d => d.id === x.director_id); return `${esc(data.schools.find(s => s.id === director?.school_id)?.name || '')}: ${x.decision === 'connected' ? 'Conectado' : 'Não conectado'}`; }).join('<br>') || '—'}</td></tr>`; }).join('')}</tbody></table></div>`);
  const outcome = selected.status === 'classified' ? panel(`<h2>Resultado da turma</h2><div class="table-wrap"><table><thead><tr><th>Professor fictício</th><th>Resultado</th></tr></thead><tbody>${teachers.map(p => `<tr><td>${esc(p.persona_name)}</td><td>${esc(data.schools.find(s => s.id === p.result_school_id)?.name || 'Será atendido(a) na URE')}</td></tr>`).join('')}</tbody></table></div>`) : '';
  return shell('Painel do administrador', `<div class="admin-stack">${top}${metrics}${listPanel}${register}${table}${preview}${detail}${outcome}</div>`, adminLinks);
}

function presentationPage(data, cohorts) {
  const { cohort, participants, schools, decisions } = data;
  const teachers = participants.filter(p => p.role === 'teacher');
  const directors = participants.filter(p => p.role === 'director');
  const submitted = teachers.filter(p => p.submitted_at).length;
  const connected = decisions.filter(d => d.decision === 'connected');
  const matched = teachers.filter(p => p.result_school_id);
  const connectedDirectors = new Set(connected.map(x => x.director_id)).size;
  const classified = cohort.status === 'classified';
  const progress = (value, total) => total ? Math.round(value * 100 / total) : 0;
  const stage = (label, value, total, color) => `<div class="dash-stage"><div><strong>${label}</strong><span>${value} de ${total}</span></div><div class="dash-track"><i style="width:${progress(value,total)}%;background:${color}"></i></div></div>`;
  const participatingSchools = schools.filter(s => directors.some(d => d.school_id === s.id));
  const cards = participatingSchools.map(s => {
    const director = directors.find(d => d.school_id === s.id);
    const preferred = teachers.filter(t => director && connected.some(x => x.director_id === director.id && x.teacher_id === t.id));
    const result = matched.filter(t => t.result_school_id === s.id);
    const title = classified ? result.length ? 'Conexões finais' : 'Sem professor atribuído' : preferred.length ? 'Professores conectados' : 'Aguardando decisão';
    return `<article class="school-tile ${result.length ? 'matched' : ''}"><div class="school-icon">⌂</div><div><span>${esc(s.code)} · ${s.pei ? 'PEI' : 'Regular'}</span><h3>${esc(s.name)}</h3><p>${esc(title)}</p><strong>${(classified ? result : preferred).map(t => esc(t.persona_name)).join('<br>') || '—'}</strong></div></article>`;
  }).join('');
  const teachersWithout = teachers.filter(t => classified ? !t.result_school_id : !connected.some(x => x.teacher_id === t.id));
  const directorsWithout = directors.filter(d => classified ? !matched.some(t => t.result_school_id === d.school_id) : !connected.some(x => x.director_id === d.id));
  const teachersWith = teachers.length - teachersWithout.length;
  const mostConnected = teachers.map(t => ({ teacher: t, count: new Set(connected.filter(d => d.teacher_id === t.id).map(d => d.director_id)).size })).filter(x => x.count > 0).sort((a,b) => b.count - a.count || a.teacher.persona_name.localeCompare(b.teacher.persona_name, 'pt-BR')).slice(0, 2);
  const topTeachers = `<section class="dash-top-teachers"><span class="dash-kicker">DESTAQUES DA DINÂMICA</span><h2>Professores mais escolhidos</h2><p>Os dois professores com mais conexões de diretores${classified ? ' durante a dinâmica' : ' até agora'}.</p><div class="dash-top-grid">${mostConnected.map(({teacher, count}, index) => `<article><span class="dash-top-rank">${index + 1}º</span><div><strong>${esc(teacher.persona_name)}</strong><small>${count} ${count === 1 ? 'conexão' : 'conexões'}</small></div>${btn('Ver mini currículo', `dashboard-profile:${teacher.id}`, 'btn secondary small')}</article>`).join('') || '<p>Os destaques aparecerão quando os diretores registrarem conexões.</p>'}</div></section>`;
  const teacherChart = `<section class="school-chart" aria-label="Situação dos professores da turma"><div><span class="dash-kicker">${classified ? 'RESULTADO FINAL' : 'ACOMPANHAMENTO'}</span><h2>Situação dos professores</h2><p>${classified ? 'Resultado após a classificação automática.' : 'Escolhas dos diretores até agora. O resultado final depende da classificação.'}</p></div><div class="school-chart-bars"><div><span>${classified ? 'Com escola definida' : 'Escolhidos por uma ou mais escolas'}</span><strong>${teachersWith}</strong><div class="school-chart-track"><i style="width:${progress(teachersWith,teachers.length)}%;background:#42d4ac"></i></div></div><div><span>${classified ? 'Serão atendidos na URE' : 'Ainda sem escolha'}</span><strong>${teachersWithout.length}</strong><div class="school-chart-track"><i style="width:${progress(teachersWithout.length,teachers.length)}%;background:#ffbf5a"></i></div></div><small>Base: ${teachers.length} professores cadastrados, incluindo perfis não enviados.</small></div></section>`;
  const teacherWithoutPanel = `<div class="dash-without single"><article><span class="dash-kicker">${classified ? 'RESULTADO FINAL' : 'ATÉ AGORA'}</span><h2>Professores sem conexão <b>${teachersWithout.length}</b></h2><p>${classified ? 'Serão atendidos na URE.' : 'Ainda não foram escolhidos por uma escola.'}</p><ul>${teachersWithout.map(t => `<li>${esc(t.persona_name)}</li>`).join('') || '<li>Nenhum professor nesta situação.</li>'}</ul></article></div>`;
  const directorWithoutPanel = `<div class="dash-without single"><article><span class="dash-kicker">${classified ? 'RESULTADO FINAL' : 'ATÉ AGORA'}</span><h2>Diretores sem conexão <b>${directorsWithout.length}</b></h2><p>${classified ? 'Escolas sem professor atribuído.' : 'Ainda não conectaram um professor.'}</p><ul>${directorsWithout.map(d => `<li>${esc(d.persona_name)} <small>${esc(schools.find(s => s.id === d.school_id)?.name || '')}</small></li>`).join('') || '<li>Nenhum diretor nesta situação.</li>'}</ul></article></div>`;
  const schoolsConnected = classified ? participatingSchools.filter(s => matched.some(t => t.result_school_id === s.id)).length : participatingSchools.filter(s => directors.some(d => d.school_id === s.id && connected.some(c => c.director_id === d.id))).length;
  const schoolsWaiting = participatingSchools.length - schoolsConnected;
  const chartTotal = participatingSchools.length;
  const schoolChart = `<section class="school-chart" aria-label="Situação das escolas da turma"><div><span class="dash-kicker">VISÃO GERAL</span><h2>Situação das escolas</h2><p>${classified ? 'Distribuição final entre escolas com diretor.' : 'Conexões registradas pelos diretores até agora.'}</p></div><div class="school-chart-bars"><div><span>${classified ? 'Com professor atribuído' : 'Diretor conectou'}</span><strong>${schoolsConnected}</strong><div class="school-chart-track"><i style="width:${progress(schoolsConnected,chartTotal)}%;background:#42d4ac"></i></div></div><div><span>${classified ? 'Sem professor atribuído' : 'Aguardando conexão'}</span><strong>${schoolsWaiting}</strong><div class="school-chart-track"><i style="width:${progress(schoolsWaiting,chartTotal)}%;background:#ffbf5a"></i></div></div><small>Base: ${chartTotal} ${chartTotal === 1 ? 'escola com diretor cadastrado' : 'escolas com diretor cadastrado'}</small></div></section>`;
  const resultText = classified ? `${matched.length} professor(es) com escola definida · ${teachers.length - matched.length} serão atendidos na URE` : 'Os resultados finais aparecem após a classificação.';
  return shell('Painel da dinâmica', `<div class="dash"><div class="dash-hero"><div><span class="dash-kicker">ESCOLA SP CONECTA · SIMULAÇÃO</span><h2>${esc(cohort.name)}</h2><p>${esc(cohort.ure_name)} · ${esc(phaseName(cohort.status))}</p></div><div class="dash-controls"><span class="dashboard-refresh-label">Atualização automática a cada 10 segundos</span><label>Turma<select id="cohort-select">${cohorts.map(c => `<option value="${c.id}" ${c.id === cohort.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>${btn('Atualizar dados', 'refresh', 'btn secondary')}${btn('Voltar à administração', 'page:admin', 'btn secondary')}</div></div><div class="dash-stats"><article><span>PROFESSORES</span><b>${teachers.length}</b><small>${submitted} perfis enviados</small></article><article><span>DIRETORES</span><b>${directors.length}</b><small>${connectedDirectors} conectaram</small></article><article><span>PROFESSORES ESCOLHIDOS</span><b>${new Set(connected.map(x => x.teacher_id)).size}</b><small>por pelo menos uma escola</small></article><article><span>${classified ? 'ESCOLAS SEM ATRIBUIÇÃO' : 'DIRETORES SEM CONEXÃO'}</span><b>${classified ? directors.filter(d => !matched.some(t => t.result_school_id === d.school_id)).length : directors.filter(d => !connected.some(x => x.director_id === d.id)).length}</b><small>${classified ? 'após a classificação' : 'até este momento'}</small></article></div><div class="dash-progress"><div><span class="dash-kicker">ACOMPANHAMENTO</span><h2>O caminho da turma</h2><p>${esc(resultText)}</p></div><div>${stage('Perfis enviados',submitted,teachers.length,'#25a9ed')}${stage('Diretores que conectaram',connectedDirectors,directors.length,'#46d7b1')}${classified ? stage('Professores com escola',matched.length,teachers.length,'#ffc95a') : ''}</div></div>${teacherChart}${topTeachers}${teacherWithoutPanel}${schoolChart}${directorWithoutPanel}<div class="dash-section"><div><span class="dash-kicker">MAPA DAS ESCOLAS</span><h2>Conexões da dinâmica</h2><p>${classified ? 'Resultado final por escola e personagem fictício.' : 'Escolhas dos diretores até o momento. O resultado final depende da classificação.'}</p></div><span class="dash-count">${participatingSchools.length} ${participatingSchools.length === 1 ? 'escola' : 'escolas'}</span></div><div class="school-grid">${cards || '<p>Nenhuma escola com diretor cadastrado nesta turma.</p>'}</div></div>`, adminLinks);
}

async function saveTeacher(submit = false) {
  const profile = state.profile;
  if (submit && (!profile.photo || !profile.subjects.length || !videoId(profile.video) || !state.schoolIds.length)) throw new Error('Complete foto, disciplinas, vídeo de até cinco minutos e ao menos uma escola.');
  await api('teacher/save', actorBody({ profile, schoolIds: state.schoolIds, submit }));
  await bootstrap();
}
async function perform(action, id) {
  state.error = ''; state.notice = '';
  if (action === 'refresh') return bootstrap();
  if (action === 'logout') { await api('logout', {}); location.href = '/'; return; }
  if (action === 'clear-school-filters') { state.schoolFilter = {}; render(); return; }
  if (action === 'search-schools') { state.schoolFilter.city = document.querySelector('#school-city').value; state.schoolFilter.school = document.querySelector('#school-name').value; render(); return; }
  if (action === 'scroll-profile') { document.querySelector('#teacher-profile-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (action === 'teacher-preview') { state.teacherPreview = !state.teacherPreview; render(); return; }
  if (action === 'page') {
    const openingDashboard = id === 'dashboard' && state.page !== 'dashboard-profile' && state.data.role === 'admin';
    state.page = id;
    if (openingDashboard) { state.cohort = ''; await bootstrap(); return; }
    render(); return;
  }
  if (action === 'dashboard-profile') { state.candidate = id; state.page = 'dashboard-profile'; render(); window.scrollTo(0, 0); return; }
  if (action === 'candidate') { const detail = await api('director/profile', actorBody({ teacherId: id })); const index = state.data.candidates.findIndex(p => p.id === id); if (index >= 0) state.data.candidates[index] = detail.candidate; state.candidate = id; state.page = 'perfil'; render(); return; }
  if (action === 'school-add' && !teacherLocked() && !state.schoolIds.includes(id) && state.schoolIds.length < 20) state.schoolIds.push(id);
  else if (action === 'school-remove' && !teacherLocked()) state.schoolIds = state.schoolIds.filter(x => x !== id);
  else if ((action === 'school-up' || action === 'school-down') && !teacherLocked()) { const i = state.schoolIds.indexOf(id), j = i + (action === 'school-up' ? -1 : 1); if (i >= 0 && j >= 0 && j < state.schoolIds.length) [state.schoolIds[i], state.schoolIds[j]] = [state.schoolIds[j], state.schoolIds[i]]; }
  else if (action === 'next' && !teacherLocked()) {
    if (state.page === 'disciplinas') state.profile.subjects = [...document.querySelectorAll('input[name="subject"]:checked')].map(x => x.value);
    if (state.page === 'comentario') state.profile.comment = document.querySelector('#comment').value.trim();
    if (state.page === 'video') { state.profile.video = document.querySelector('#video').value.trim();  }
    await saveTeacher(); state.page = id;
  } else if (action === 'teacher-submit') { if (!confirm('Confirma o envio do perfil deste professor fictício?')) return; await saveTeacher(true); state.page = 'acompanhamento'; }
  else if (action === 'filter-candidates') state.candidateFilter = Object.fromEntries([['category', '#candidate-category'], ['light', '#candidate-light'], ['pei', '#candidate-pei'], ['decision', '#candidate-decision']].map(([key, selector]) => [key, document.querySelector(selector).value]));
  else if (action === 'clear-candidates') state.candidateFilter = {};
  else if (action === 'connect' || action === 'disconnect') {
    const p = state.data.candidates.find(x => x.id === id); if (!p) return;
    if (!confirm(`Confirma ${action === 'connect' ? 'Conectar' : 'Não conectar'} ${p.persona_name} à escola ${state.data.school.name}?`)) return;
    try { await api('director/decide', actorBody({ teacherId: id, decision: action === 'connect' ? 'connected' : 'not_connected' })); }
    catch (error) { if (error.status === 409) { await bootstrap(); return; } throw error; }
    await bootstrap();
  } else if (action === 'admin-activate') { if (!confirm('Ativar esta turma e liberar os links individuais?')) return; state.cohort = state.data.data.cohort.id; await api('admin/activate', { cohortId: state.cohort }); await bootstrap(); state.notice = 'Turma ativada. Os links individuais estão liberados.'; }
  else if (action === 'admin-classify') { if (!confirm('Encerrar a dinâmica, executar a classificação e divulgar o resultado aos professores?')) return; await api('admin/classify', { cohortId: state.data.data.cohort.id }); await bootstrap(); }
  else if (action === 'admin-delete-cohort') { const c = state.data.data.cohort; if (prompt(`Para excluir definitivamente a turma ${c.name}, digite EXCLUIR. Todos os participantes, escolas, escolhas e resultados serão apagados.`) !== 'EXCLUIR') return; await api('admin/delete-cohort', { cohortId: c.id }); state.cohort = ''; state.page = 'admin'; state.notice = 'Turma excluída.'; await bootstrap(); }
  else if (action === 'admin-preview') state.preview = await api('admin/preview', { participantId: id });
  else if (action === 'preview-close') state.preview = null;
  else if (action === 'admin-copy-list') { await navigator.clipboard.writeText(state.data.data.publicListLink); state.notice = 'Link da página copiado.'; }
  else if (action === 'admin-copy') { const p = state.data.data.participants.find(x => x.id === id); await navigator.clipboard.writeText(p.link); state.notice = 'Link individual copiado.'; }
  else if (action === 'admin-open') { location.href = `/participante?as=${encodeURIComponent(id)}`; return; }
  else if (action === 'admin-remove') { if (!confirm('Remover este participante da turma em preparação?')) return; await api('admin/remove-participant', { participantId: id }); await bootstrap(); }
  else if (action === 'admin-send') { state.sending = true; render(); try { await api('admin/send', { participantId: id }); state.notice = 'Convite enviado.'; } finally { state.sending = false; await bootstrap(); } }
  else if (action === 'admin-send-all') { state.sending = true; render(); let success = 0, failed = 0; for (const p of state.data.data.participants.filter(x => x.email && x.email_status !== 'sent')) { try { await api('admin/send', { participantId: p.id }); success++; } catch { failed++; } } state.sending = false; await bootstrap(); state.notice = `${success} convite(s) enviado(s); ${failed} falha(s).`; }
  else if (action === 'admin-home') { location.href = '/admin'; return; }
  render();
}

root.addEventListener('click', event => {
  const element = event.target.closest('[data-action]'); if (!element || element.disabled) return;
  const [action, ...parts] = element.dataset.action.split(':');
  Promise.resolve(perform(action, parts.join(':'))).catch(errorOut);
});
root.addEventListener('submit', event => {
  event.preventDefault(); const form = event.target, values = Object.fromEntries(new FormData(form));
  if (form.id === 'access-form') api('login', { token: values.token, kind: location.pathname === '/admin' ? 'admin' : 'participant' }).then(() => { history.replaceState({}, '', location.pathname === '/admin' ? '/admin' : '/participante'); bootstrap(); }).catch(errorOut);
  else if (form.id === 'create-cohort') api('admin/create-cohort', values).then(data => { state.cohort = data.cohort.id; bootstrap(); }).catch(errorOut);
  else if (form.id === 'add-participant') api('admin/add-participant', { ...values, cohortId: state.data.data.cohort.id }).then(bootstrap).catch(errorOut);
});
root.addEventListener('change', event => {
  if (event.target.id === 'cohort-select') { state.cohort = event.target.value; state.preview = null; bootstrap(); }
  if (event.target.id === 'school-city') { state.schoolFilter.city = event.target.value; state.schoolFilter.school = ''; render(); }
  if (event.target.id === 'photo-input') readPhoto(event.target.files?.[0]);
});
root.addEventListener('input', event => { if (event.target.id === 'comment') document.querySelector('#comment-count').textContent = event.target.value.length; if (event.target.name === 'subject') document.querySelector('#subject-count').textContent = `${document.querySelectorAll('input[name=subject]:checked').length} selecionadas`; if (event.target.id === 'video') { const id = videoId(event.target.value); document.querySelector('#video-preview').innerHTML = id ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}" title="Prévia do vídeo" allowfullscreen></iframe>` : 'A prévia do vídeo aparece aqui'; } if (event.target.id === 'school-search') { state.schoolFilter.search = event.target.value; const i = event.target.selectionStart; render(); const field = document.querySelector('#school-search'); field?.focus(); field?.setSelectionRange(i, i); } });
function readPhoto(file) {
  if (!file) return;
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) return errorOut(new Error('Escolha JPG ou PNG de até 5 MB.'));
  const reader = new FileReader(); reader.onload = () => { const img = new Image(); img.onload = () => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const side = Math.min(img.width, img.height); canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256); state.profile.photo = canvas.toDataURL('image/jpeg', .7); const thumbnail = document.createElement('canvas'); thumbnail.width = thumbnail.height = 64; thumbnail.getContext('2d').drawImage(canvas, 0, 0, 64, 64); state.profile.photo_thumbnail = thumbnail.toDataURL('image/jpeg', .65); render(); }; img.src = reader.result; }; reader.readAsDataURL(file);
}
if (location.pathname === '/lista' || location.pathname === '/turma') startPublicList();
else bootstrap();

let dashboardRefreshInFlight = false;
setInterval(async () => {
  if (dashboardRefreshInFlight || state.data?.role !== 'admin' || state.page !== 'dashboard' || document.hidden || document.activeElement?.id === 'cohort-select') return;
  const cohortId = state.data.data?.cohort?.id;
  if (!cohortId) return;
  dashboardRefreshInFlight = true;
  try {
    const fresh = await api('bootstrap', undefined, `&cohort=${encodeURIComponent(cohortId)}`);
    if (state.page !== 'dashboard' || state.data?.role !== 'admin' || state.data.data?.cohort?.id !== cohortId || (state.cohort && state.cohort !== cohortId)) return;
    state.data = fresh;
    render();
  } catch { /* Keep the last displayed data and retry on the next interval. */ }
  finally { dashboardRefreshInFlight = false; }
}, 10000);

async function startPublicList() {
  let loading = false, listView = 'acessos';
  async function refreshList() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch('/api?action=public-list', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Não foi possível carregar a lista.');
      const list = data.participants, done = list.filter(p => p.accessed).length;
      const nameGroup = (role, label) => { const people = list.filter(p => p.role === role); return `<section class="public-name-group"><h2>${label} <span>${people.length}</span></h2><ul>${people.map(p => `<li>${esc(p.name)}</li>`).join('') || '<li>Nenhum participante.</li>'}</ul></section>`; };
      const namesView = `<div class="public-name-groups">${nameGroup('teacher', 'Professores')}${nameGroup('director', 'Diretores')}</div>`;
      root.innerHTML = `<main class="public-list"><header class="public-list-header"><img src="${logo}" alt="Escola SP Conecta"><div><span>DINÂMICA · ACESSO À TURMA</span><h1>${esc(data.cohort.name)}</h1><p>Encontre seu nome e clique em <strong>Acessar</strong>.</p></div><div class="public-count"><strong>${done} / ${list.length}</strong><span>já acessaram</span></div></header><section class="public-address"><span>LINK PARA ACESSAR ESTA PÁGINA</span><strong>${esc(location.host + '/turma')}</strong><small>Compartilhe somente com os participantes desta turma.</small></section><nav class="public-tabs" aria-label="Visualização da turma"><button type="button" data-list-view="acessos" aria-pressed="${listView === 'acessos'}">Links de acesso</button><button type="button" data-list-view="nomes" aria-pressed="${listView === 'nomes'}">Lista de nomes</button></nav><div class="public-toolbar"><h2>${listView === 'nomes' ? 'Professores e diretores' : 'Participantes'}</h2><span>Atualização automática a cada 3 segundos</span></div>${listView === 'nomes' ? namesView : `<div class="public-grid">${list.map(p => `<article class="public-person ${p.accessed ? 'accessed' : ''}"><div><strong>${esc(p.name)}</strong>${p.reference ? `<span class="public-reference">${esc(p.reference)}</span>` : ''}<span>${p.role === 'teacher' ? 'Professor' : 'Diretor'} · ${p.accessed ? '✓ Acessou' : 'Aguardando acesso'}</span></div><a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Acessar →</a></article>`).join('') || '<p>Nenhum participante cadastrado.</p>'}</div>`}</main>`;
      root.querySelectorAll('[data-list-view]').forEach(button => button.addEventListener('click', () => { listView = button.dataset.listView; refreshList(); }));
    } catch (error) {
      root.innerHTML = `<main class="entry"><h1>Links da turma</h1><p>${esc(error.message)}</p><p>A página tentará novamente em alguns segundos.</p></main>`;
    } finally { loading = false; }
  }
  await refreshList();
  setInterval(refreshList, 3000);
}
