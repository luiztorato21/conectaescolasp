export const ureName = 'URE Horizonte Paulista (fictícia)';

const schoolNames = [
  'Escola Estadual Vale das Acácias', 'Escola Estadual Caminhos do Sol',
  'Escola Estadual Jardim das Ideias', 'Escola Estadual Ponte do Saber',
  'Escola Estadual Vila Aurora', 'Escola Estadual Rio de Histórias',
  'Escola Estadual Horizonte Azul', 'Escola Estadual Bosque das Letras',
  'Escola Estadual Estação do Futuro', 'Escola Estadual Serra da Imaginação',
];
export const schoolTemplates = schoolNames.map((name, i) => ({
  code: `FIC${String(i + 1).padStart(3, '0')}`,
  name,
  city: 'Município Horizonte (fictício)',
  pei: i === 1 || i === 4 || i === 7,
  levels: i % 3 === 0
    ? ['Anos finais do Ensino Fundamental', 'Ensino Médio', 'EJA']
    : i % 3 === 1 ? ['Ensino Médio'] : ['Anos finais do Ensino Fundamental', 'Ensino Médio'],
}));

const teacherNames = [
  'Ana Aurora Mendes', 'Bruno Vale Nogueira', 'Clara Jardim Farias',
  'Daniel Horizonte Reis', 'Elisa Sol Monteiro', 'Felipe Bosque Duarte',
  'Gabriela Ponte Lima', 'Henrique Serra Costa', 'Isabela Estação Rocha',
  'João Caminhos Teixeira', 'Larissa Rio Batista', 'Mateus Vila Cardoso',
  'Nina Acácias Ferreira', 'Otávio Futuro Ribeiro', 'Paula Letras Almeida',
  'Rafael Ribeiro Prado', 'Samara Flores Martins', 'Tiago Nascimento Luz',
  'Ursula Lima Prado', 'Valéria Campos Nunes', 'Wagner Alves Costa',
  'Xênia Duarte Melo', 'Yara Freitas Ramos', 'Zélia Martins Rocha', 'Adriano Silva Torres',
];
const subjectSets = [
  [['Língua Portuguesa', 'Literatura'], ['Arte']],
  [['Matemática'], ['Física']],
  [['História'], ['Geografia']],
  [['Ciências'], ['Biologia']],
  [['Geografia'], ['História']],
  [['Arte'], ['Língua Portuguesa']],
  [['Educação Física'], ['Biologia']],
  [['Física'], ['Matemática']],
  [['Biologia'], ['Ciências']],
  [['Língua Inglesa'], ['Língua Portuguesa']],
  [['Química'], ['Ciências']],
  [['Sociologia'], ['História']],
  [['Filosofia'], ['Sociologia']],
  [['Matemática'], ['Química']],
  [['Língua Portuguesa'], ['Língua Inglesa']],
  [['História'], ['Filosofia']],
  [['Biologia'], ['Ciências']],
  [['Geografia'], ['Sociologia']],
  [['Arte'], ['Literatura']],
  [['Educação Física'], ['Ciências']],
  [['Química'], ['Física']],
  [['Filosofia'], ['História']],
  [['Língua Inglesa'], ['Literatura']],
  [['Sociologia'], ['Geografia']],
  [['Matemática'], ['Física']],
];
export const teacherTemplates = teacherNames.map((name, i) => ({
  name,
  role: 'Professor de Educação Básica II',
  category: ['Efetivo', 'O', 'OFA'][i % 3],
  subjects: subjectSets[i][0],
  related: subjectSets[i][1],
  pei: i % 3 !== 1,
  light: ['amarelo', 'verde', 'vermelho'][i % 3],
  history: [
    ['vermelho', 'amarelo', 'verde', 'amarelo'],
    ['amarelo', 'amarelo', 'verde', 'verde'],
    ['vermelho', 'amarelo', 'vermelho', 'vermelho'],
  ][i % 3],
  score: `${78 + i},${(i * 3) % 10}`,
  pss: `${68 + i},${(i * 7) % 10}`,
  di: '1',
  age: 29 + i,
  start: `01/02/${2010 + i}`,
  cpf: '***.***.***-**',
}));

export const directorNames = [
  'Marina Oliveira', 'Ricardo Azevedo', 'Sofia Campos', 'André Navarro',
  'Beatriz Luz', 'Carlos Pimentel', 'Débora Vieira', 'Eduardo Torres',
  'Fernanda Barros', 'Gustavo Melo',
];

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function invitationEmail(participant, cohort, link) {
  const safeLink = escapeHtml(link);
  const action = `<a href="${safeLink}">Acessar meu personagem no Escola SP Conecta</a>`;
  if (participant.role === 'director') return {
    subject: 'Simulação Escola SP Conecta — acesso do diretor',
    html: `<p><strong>SIMULAÇÃO COM PERSONAGENS FICTÍCIOS</strong></p>
      <p>Prezado(a) participante,</p>
      <p>Você foi convidado(a) para atuar como diretor(a) fictício(a) na dinâmica Escola SP Conecta da turma ${escapeHtml(cohort.name)}.</p>
      <p>Seu personagem é <strong>${escapeHtml(participant.persona_name)}</strong>. Use seu link individual para acessar a escola fictícia e decidir sobre os professores que a escolheram.</p>
      <p>${action}</p><p>Este convite é pessoal. Não compartilhe o link.</p>`,
  };
  return {
    subject: 'Simulação Escola SP Conecta — acesso do professor',
    html: `<p><strong>SIMULAÇÃO COM PERSONAGENS FICTÍCIOS — ESTA MENSAGEM NÃO É UMA COMUNICAÇÃO FUNCIONAL REAL</strong></p>
      <p>Prezado(a) docente,</p>
      <p>Você foi indicado(a) à não permanência do exercício na unidade escolar em que atua, nos termos do artigo 7º-A da Resolução SEDUC nº 83/2025. Essa indicação não implica perda de cargo ou função: seu objetivo é alinhar seu perfil profissional às necessidades pedagógicas das escolas, possibilitando sua recolocação no Processo Anual de Atribuição de Classes e Aulas 2027.</p>
      <p>Para isso, cadastre seu perfil profissional, incluindo um vídeo de apresentação, na funcionalidade Escola SP Conecta da Secretaria Escolar Digital SED por meio de seu link individual: ${action}, até ${escapeHtml(cohort.deadline_text)}. Os gestores das escolas estaduais das Unidades Regionais de Ensino indicadas por você poderão conhecer seu perfil e se conectar com você para compor suas equipes em 2027.</p>
      <p>Atenção: sem o cadastro no prazo, seu perfil não será exibido aos gestores, e você será atendido(a) pela Comissão Regional de Atribuição de Classes e Aulas, com as classes e aulas disponíveis em sua Unidade Regional de Ensino de classificação.</p>
      <p>As orientações completas estão no Documento Orientador do Escola SP Conecta, no site da sua Unidade Regional de Ensino. Em caso de dúvidas, procure a Comissão Regional de Atribuição de Classes e Aulas da sua URE.</p>
      <p>Atenciosamente,</p><p>Diretoria de Pessoas — DIPES<br>Secretaria da Educação do Estado de São Paulo</p>`,
  };
}
