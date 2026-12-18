# Después de Medianoche — MVP Juego de Fiesta

Aplicación web *mobile-first* de preguntas picantes para jugar en un solo dispositivo móvil pasándolo entre amigos, sin autenticación.

## Requisitos previos
- Node.js 18+
- Un proyecto en [Supabase](https://supabase.com)

## 1. Configurar Supabase
1. Abre el **SQL Editor** de tu proyecto en Supabase.
2. Ejecuta el contenido de `supabase/schema.sql` para crear la tabla `questions` y sus políticas RLS públicas.

## 2. Variables de entorno
Copia `.env.example` a `.env` y rellena tus credenciales de Supabase:
```bash
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-publica
```

## 3. Instalación y ejecución
```bash
npm install
npm run dev
```
# juego-fiesta
