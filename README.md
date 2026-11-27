# Escola SP Conecta — dinâmica com turmas

Aplicação Vite na Vercel, API em `api/index.js` e dados no Supabase. Professores, diretores, escolas e URE exibidos na dinâmica são fictícios. Nome e e-mail reais dos participantes servem apenas para distribuir convites. A aplicação não usa `localStorage` como banco de dados.

## Fluxo

1. O administrador cria uma turma e cadastra participantes com nome, e-mail e papel. Até 15 professores e 10 diretores fictícios são atribuídos automaticamente, cada diretor a uma das 10 escolas fictícias.
2. O painel mostra o e-mail completo e o link individual de cada pessoa. O administrador envia um convite ou todos os pendentes. O envio é feito pela API da Vercel usando Gmail SMTP.
3. O administrador ativa a turma. Só uma turma pode estar ativa. Professores preenchem o perfil e ordenam escolas; diretores veem apenas os professores que escolheram sua escola e podem conectar **um** deles. Os outros botões Conectar ficam desabilitados sem mensagem.
4. O administrador executa a classificação. O sistema escolhe, para cada professor, a primeira escola de sua lista de prioridades que o conectou. Caso nenhuma tenha conectado, o resultado é atendimento na URE. O resultado só aparece depois da classificação.
5. Uma nova turma começa vazia. Turmas anteriores permanecem disponíveis para consulta.

## Configuração

1. Crie um projeto Supabase dedicado e execute [supabase/schema.sql](supabase/schema.sql) no SQL Editor.
2. Configure no projeto Vercel as variáveis abaixo para produção e preview. Nenhum segredo deve entrar no Git ou no Vite:

   | Variável | Valor |
   | --- | --- |
   | `SUPABASE_URL` | URL do projeto Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Chave secreta de serviço do projeto Supabase |
   | `SESSION_SECRET` | Segredo aleatório de ao menos 32 bytes |
   | `TOKEN_ENCRYPTION_KEY` | Outro segredo aleatório de ao menos 32 bytes |
   | `ADMIN_ACCESS_KEY` | Código aleatório exclusivo do administrador |
   | `APP_URL` | `https://conectaescolasp.vercel.app` |
   | `GMAIL_ADDRESS` | Conta Gmail remetente |
   | `GMAIL_APP_PASSWORD` | Senha de app da conta Gmail, com verificação em duas etapas |

3. O link do administrador é `https://conectaescolasp.vercel.app/?admin=ADMIN_ACCESS_KEY`. Ao abrir, o código é trocado por um cookie de sessão e removido da barra de endereço.
4. Faça um envio de teste para uma conta sua antes de convidar uma turma inteira. O painel registra os envios bem-sucedidos e as falhas.

As tabelas têm RLS habilitado e não concedem leitura direta ao navegador. A chave de serviço e a senha do Gmail são usadas somente na função da Vercel. Os links individuais são aleatórios; o banco guarda seu hash e uma cópia criptografada para prévia e reenvio. O acesso do administrador a um personagem fica registrado em `audit_events`.

## Desenvolvimento

```bash
npm install
npm run build
```

Para testar a API localmente com variáveis configuradas, use `vercel dev`. `npm run dev` executa apenas a interface Vite.
