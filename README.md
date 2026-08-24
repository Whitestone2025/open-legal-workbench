# Open Legal Workbench

Sistema de gestión legal con aislamiento completo de credenciales y separación estricta de responsabilidades.

## Estado: Release Candidate 8

**Versión**: 0.1.0-rc.8  
**Fecha**: 2026-01-23  
**Estado**: Production Ready (con limitaciones documentadas)

## Características RC.8

- ✅ **Aislamiento de credenciales**: Las credenciales Google nunca entran al entorno Hermes
- ✅ **Host-state separado**: Estado de autenticación fuera del perfil Hermes
- ✅ **Atestación NemoClaw**: Sandbox atestado requerido para automatización Google
- ✅ **Modo prepare-only**: Hermes nativo solo prepara, no ejecuta automáticamente
- ✅ **Provider-auth aislado**: Cada proveedor tiene su propia autenticación
- ✅ **Migración reversible**: Estado RC.7 puede migrarse y revertirse
- ✅ **Descubrimiento portable**: LibreOffice y Poppler detectados automáticamente
- ✅ **Doctor integral**: Verificación completa del sistema

## Instalación rápida

```bash
# Clonar repositorio
git clone https://github.com/Whitestone2025/open-legal-workbench.git
cd open-legal-workbench

# Instalar dependencias
npm install

# Verificar instalación
npm run doctor

# Ejecutar tests (151 tests)
npm test
```

## Configuración inicial

### 1. Inicializar perfil de firma

```bash
node scripts/olw-profile.mjs install --root ./mi-firma
```

### 2. Configurar modelos

Crear `models.json`:

```json
{
  "primary": { "provider": "openai", "model": "gpt-4" },
  "research": { "provider": "openai", "model": "gpt-4" },
  "review": { "provider": "openai", "model": "gpt-4" },
  "fast": { "provider": "openai", "model": "gpt-3.5-turbo" },
  "vision": { "provider": "openai", "model": "gpt-4-vision-preview" },
  "goal_judge": { "provider": "openai", "model": "gpt-4" }
}
```

Aplicar configuración:

```bash
node scripts/olw.mjs configure-models --root ./mi-firma --file models.json
```

### 3. Autenticar Google Workspace

Crear `google-config.json`:

```json
{
  "account": "abogado@example.com",
  "driveRootId": "1ABC...",
  "gogHome": "~/.config/olw-host/gog",
  "keyring": {
    "backend": "file",
    "passwordEnv": "OLW_GOG_KEYRING_PASSWORD"
  },
  "storageMode": "google-workspace"
}
```

Configurar Google:

```bash
node scripts/olw.mjs configure-google --root ./mi-firma --file google-config.json
```

### 4. Verificar con doctor

```bash
node scripts/doctor.mjs ./mi-firma
```

## Uso básico

### Crear cliente

```bash
node scripts/olw.mjs create-client --root ./mi-firma --file client.json --actor-id abogado-001
```

### Abrir asunto

```bash
node scripts/olw.mjs open-matter --root ./mi-firma --file matter.json --actor-id abogado-001
```

### Ejecutar paquete

```bash
node scripts/olw.mjs run-package --root ./mi-firma --file package.json --actor-id abogado-001
```

## Seguridad

### Aislamiento de credenciales

```bash
# Verificar que las credenciales están filtradas
node scripts/verify-credential-isolation.mjs
```

### Atestación NemoClaw

Sin atestación válida, la automatización Google está bloqueada:

```
GOOGLE_HARDENING_REQUIRED: Attestation file not found
Native mode is prepare-only. Automatic execution is blocked.
```

### Provider-auth aislado

Cada proveedor tiene su propia autenticación:

```bash
# Verificar aislamiento de proveedores
node scripts/verify-provider-auth.mjs
```

## Migración desde RC.7

```bash
# Verificar estado legado
node scripts/olw.mjs google-doctor --root ./mi-firma

# Migrar estado (reversible)
node scripts/olw.mjs migrate-google-state --root ./mi-firma

# Verificar migración
node scripts/doctor.mjs ./mi-firma

# Revertir migración si es necesario
node scripts/olw.mjs revert-google-migration --root ./mi-firma
```

## Documentación

- [QUICKSTART.md](./docs/QUICKSTART.md) - Guía rápida
- [MANUAL.md](./docs/MANUAL.md) - Manual completo del abogado
- [TROUBLESHOOTING.md](./docs/manuals/TROUBLESHOOTING.md) - Solución de problemas
- [SECURITY-ARCHITECTURE.md](./docs/SECURITY-ARCHITECTURE.md) - Arquitectura de seguridad
- [SKILL-FACTORY.md](./docs/SKILL-FACTORY.md) - Fábrica de skills

## Tests

```bash
# Suite completa (151 tests)
npm test

# Tests específicos
npm run test:core          # Tests de núcleo
npm run test:render        # Tests de renderizado
npm run test:security      # Tests de seguridad

# Verificación de publicación
npm run verify
```

## Requisitos

- Node.js 18+
- Hermes Desktop (opcional, para UI)
- LibreOffice (para renderizado DOCX/PDF)
- Poppler (para procesamiento PDF)

## Licencia

Apache-2.0

## Soporte

- Issues: https://github.com/Whitestone2025/open-legal-workbench/issues
- Documentación: https://github.com/Whitestone2025/open-legal-workbench/wiki
