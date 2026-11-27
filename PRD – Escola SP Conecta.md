# PRD Escola SP Conecta

## Objetivo

Executar uma dinâmica de roleplay entre participantes reais que recebem personagens fictícios de professor e diretor. O administrador acompanha as etapas, aciona a classificação e divulga o resultado. Nome e e-mail reais são usados somente para cadastrar e convidar participantes; os dados apresentados na dinâmica são fictícios.

## Turmas e personagens

- Há uma única turma ativa por vez. As quatro turmas acontecem em momentos distintos e podem ter menos de 25 participantes.
- Cada turma admite até 15 professores fictícios e 10 diretores fictícios, vinculados a 10 escolas fictícias de uma mesma URE fictícia.
- O administrador cadastra nome real, e-mail e tipo de cada participante. O sistema atribui automaticamente um personagem fictício e, para o diretor, uma escola fictícia. O participante não escolhe nem confirma personagem.
- Nova turma começa com respostas vazias. Turmas anteriores permanecem consultáveis; seus links, decisões e resultados não se misturam aos da turma seguinte.
- Os perfis antigos definidos diretamente no código e o estado em `localStorage` deixam de ser fonte de dados. O Supabase guarda turmas, personagens, perfis, prioridades, decisões, envios e resultados.

## Acesso e convites

- Cada participante recebe um link individual. Seu link abre apenas o personagem atribuído; o acesso depende de token aleatório. O administrador tem um link exclusivo e uma sessão própria.
- No painel, o administrador vê a prévia completa do e-mail e pode enviar individualmente ou para todos os ainda não enviados, além de copiar o link e abrir qualquer personagem para acompanhamento. Acesso administrativo a personagens fica registrado.
- A função da Vercel envia o e-mail pela API transacional do Brevo, no plano gratuito, com remetente verificado. O banco registra sucesso ou falha por participante. Nenhum segredo fica no navegador ou no Git.
- O convite do professor usa o texto fornecido para a dinâmica, substitui o endereço da SED pelo link individual, usa o prazo configurado na turma e traz **Simulação** no assunto e aviso de personagens fictícios no corpo. O convite do diretor identifica seu personagem e escola fictícios.

## Fases da turma

1. **Preparação:** cadastrar turma e participantes; visualizar e enviar convites. Links abertos antes da ativação exibem espera.
2. **Dinâmica ativa:** professores montam e enviam os perfis; diretores veem candidatos que escolheram suas escolas e registram decisões.
3. **Classificação:** o administrador encerra a dinâmica e executa uma vez a atribuição automática. A partir daí, os perfis e decisões ficam bloqueados e o resultado é divulgado.

O banco impede duas turmas ativas ao mesmo tempo. O administrador controla a ativação e a classificação pelo painel.

## Visão professor

O professor vê dados fictícios do personagem, seleciona disciplinas habilitadas ou correlatas, adiciona foto, apresentação e vídeo do YouTube com duração informada de até cinco minutos. Escolhe escolas fictícias com filtros de PEI e etapa de ensino e ordena a prioridade. Só professores credenciados podem escolher escolas PEI. O diretor não vê a lista completa nem a prioridade.

Antes do envio, o professor pode salvar o rascunho. Após enviar, pode atualizar o perfil enquanto a turma está ativa. No acompanhamento, vê **Em análise** até a classificação. Depois vê a escola definida e sua posição de prioridade ou a mensagem **“Você será atendido(a) na URE”**.

## Visão diretor

O diretor entra diretamente em seu personagem e escola fictícios. Vê apenas professores que enviaram o perfil e escolheram sua escola. A lista permite filtrar por nome, categoria, farol, PEI e decisão. O mini currículo exibe dados do personagem, apresentação, vídeo, disciplinas e, somente nesta visão, o gráfico **Avaliação Diagnóstica - Farol**: quatro barras coloridas para Parcial 2025, Final 2025, Parcial 2026 e Final 2026, com linha e pontos no topo.

O diretor confirma **Conectar** ou **Não conectar**. Pode conectar no máximo **um** professor. Depois da conexão, os demais botões Conectar ficam desabilitados sem mensagem; pode mudar sua escolha desfazendo a conexão antes do encerramento. O banco aplica a mesma regra para acessos simultâneos. Após a classificação, o diretor vê o resultado de sua escola.

## Regra de classificação

Para cada professor que enviou o perfil, o sistema percorre as escolas escolhidas na ordem de prioridade e define a primeira cujo diretor marcou **Conectar**. Se nenhuma escola o conectou, o resultado é atendimento na URE. A classificação ocorre somente quando o administrador aciona a etapa final. O professor não escolhe nem confirma a escola final.

## Painel do administrador

O painel mostra participantes, convites enviados ou falhos, perfis concluídos, escolhas dos professores, decisões de cada diretor e resultados. O administrador pode criar turma, cadastrar ou remover participantes antes da ativação, visualizar e enviar convites, ativar a turma, abrir qualquer personagem, atualizar o acompanhamento e executar a classificação. A criação de uma nova turma substitui o reset do navegador e preserva o histórico das anteriores.

## Regras técnicas

- A API da Vercel é a única camada que usa a chave de serviço do Supabase e a chave da API do Brevo.
- Tokens de convite são aleatórios e armazenados no banco como hash e cópia criptografada para prévia e reenvio. Sessões usam cookie HTTP-only.
- As tabelas do Supabase têm RLS habilitado e não concedem leitura direta a visitantes.
- A classificação é transacional e o banco impede mais de uma conexão por diretor e mais de uma turma ativa.
- Os dados fictícios são gerados para cada turma e persistidos no banco; dados reais de contato só aparecem no painel do administrador.
