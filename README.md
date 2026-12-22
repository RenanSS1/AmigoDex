# AmigoDex — PalHeimMon (Temporada 1)

Card game colecionável (PWA) do universo **PalHeimMon — Os Arautos da Discórdia Quântica**, com abertura de pacotes, evolução de cartas, álbum, montagem de decks, batalhas PvE (incluindo o Desafio do Criador) e PvP em tempo real.

## Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Framer Motion, Lucide React
- **PWA:** `vite-plugin-pwa` (cache offline de assets e cartas)
- **Backend / Realtime / Auth:** Supabase (PostgreSQL, Auth com Google OAuth, Realtime para PvP e Storage opcional para artes de cartas)
- **Hospedagem:** Cloudflare Pages

## Variáveis de Ambiente

Crie um arquivo `.env.local` (ou configure as variáveis no painel do Cloudflare Pages) com base em [`.env.example`](.env.example):

```env
VITE_SUPABASE_URL="https://SEU-PROJETO.supabase.co"
VITE_SUPABASE_ANON_KEY="SUA_CHAVE_ANON_PUBLICA"
```

> Sem essas variáveis configuradas, o app funciona automaticamente em **Modo Local** (`localStorage`). Nunca commite chaves reais no repositório.

## Comandos

```bash
# Instalar dependências
npm install

# Rodar em desenvolvimento (http://localhost:3000)
npm run dev

# Verificar tipos (TypeScript)
npm run lint

# Executar testes das regras do jogo
npx tsx src/game/rules.test.ts

# Gerar build de produção (dist/)
npm run build

# Pré-visualizar o build de produção
npm run preview
```

## Segurança em Produção

- Controles de **Modo Dev / Testes** (`devInfinitePacks`, `devFreeEvolution`, `+1000 Moedas`, `Liberar todas as cartas`, etc.) e o painel **Admin** ficam bloqueados para usuários comuns (`isAdmin = false`) em builds de produção (`import.meta.env.PROD`).
- O perfil local inicial em produção nasce com `isAdmin = false`, e a sincronização com o Supabase sempre trata `profiles.is_admin` como fonte da verdade.
