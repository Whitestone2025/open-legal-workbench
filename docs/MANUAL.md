# Manual del Abogado - Open Legal Workbench RC.8

## Introducción

Open Legal Workbench es un sistema de gestión legal que opera con aislamiento completo de credenciales y separación estricta de responsabilidades. Este manual explica cómo usar el sistema de forma segura y efectiva.

## Conceptos fundamentales

### Aislamiento de seguridad

El sistema RC.8 implementa múltiples capas de aislamiento:

1. **Entorno Hermes aislado**: Las credenciales Google nunca entran al entorno donde corre Hermes
2. **Host-state separado**: El estado de autenticación vive en `~/.config/olw-host/`, fuera del perfil
3. **Provider-auth aislado**: Cada proveedor (Google, Microsoft, etc.) tiene su propia autenticación
4. **Modo prepare-only**: Hermes nativo solo prepara acciones, no las ejecuta automáticamente

### Flujo de trabajo seguro

```
1. Preparación (Hermes) → Plan de acción sin credenciales
2. Autorización (Humano) → Grant firmado con expiración
3. Ejecución (Host) → Ejecuta con credenciales aisladas
4. Receipt → Comprobante idempotente de ejecución
```

## Configuración inicial

### Paso 1: Instalar el sistema

```bash
npm install
npm run doctor
```

El doctor verifica que todos los componentes estén correctamente instalados.

### Paso 2: Inicializar perfil de firma

```bash
node scripts/olw-profile.mjs install --root ./mi-firma
```

Esto crea la estructura aislada:
```
mi-firma/
├── profiles/
│   └── open-legal-workbench/
│       ├── state/
│       │   ├── providers/
│       │   │   └── google-auth.json
│       │   └── nemoclaw-attestation.json
│       └── workspace/
└── desktop/
```

### Paso 3: Configurar modelos

Crea `models.json`:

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

Aplica la configuración:

```bash
node scripts/olw.mjs configure-models --root ./mi-firma --file models.json
```

### Paso 4: Autenticar Google Workspace

Crea `google-config.json`:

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

Configura Google:

```bash
node scripts/olw.mjs configure-google --root ./mi-firma --file google-config.json
```

### Paso 5: Verificar con doctor

```bash
node scripts/doctor.mjs ./mi-firma
```

Deberías ver:
```
🔍 Open Legal Workbench - Doctor Integral

1️⃣  Checking environment isolation...
   Keyring password filtered: ✅
   Google credentials filtered: ✅
   Gog path filtered: ✅
   Hermes-welaw path filtered: ✅

2️⃣  Checking provider authentication isolation...
   Shared auth blocked: ✅
   Google provider auth: ✅

3️⃣  Checking NemoClaw attestation...
   Attestation valid: ✅

4️⃣  Checking Google state migration...
   No legacy state: ✅

5️⃣  Checking prepare-only mode...
   Mode: prepare-only
   Verified: ✅

============================================================
✅ All checks passed
============================================================
```

## Uso diario

### Crear un cliente

Crea `client.json`:

```json
{
  "clientId": "cli_juan-perez",
  "name": "Juan Pérez",
  "email": "juan@example.com",
  "jurisdiction": "MEX",
  "createdAt": "2026-01-15T10:00:00Z"
}
```

Ejecuta:

```bash
node scripts/olw.mjs create-client --root ./mi-firma --file client.json --actor-id abogado-001
```

### Abrir un asunto

Crea `matter.json`:

```json
{
  "matterId": "mat_contrato-2026-001",
  "clientId": "cli_juan-perez",
  "title": "Contrato de servicios profesionales",
  "jurisdiction": "MEX",
  "openedAt": "2026-01-15T10:30:00Z"
}
```

Ejecuta:

```bash
node scripts/olw.mjs open-matter --root ./mi-firma --file matter.json --actor-id abogado-001
```

### Ejecutar un paquete

Crea `package.json`:

```json
{
  "packageId": "pkg_contrato-servicios",
  "matterId": "mat_contrato-2026-001",
  "inputs": {
    "clientName": "Juan Pérez",
    "serviceType": "Consultoría legal",
    "fee": 50000,
    "duration": "12 meses"
  },
  "actorId": "abogado-001"
}
```

Ejecuta:

```bash
node scripts/olw.mjs run-package --root ./mi-firma --file package.json --actor-id abogado-001
```

El sistema generará:
- Contrato en HTML, DOCX y PDF
- Anexos necesarios
- Manifiestos de integridad
- Recibos de ejecución

### Automatización Google (con atestación)

Si tienes NemoClaw/OpenShell atestado, puedes automatizar operaciones Google:

```bash
# Crear carpeta en Drive
node scripts/olw-host.mjs execute \
  --action '{"type":"drive.createFolder","params":{"name":"Cliente Juan Pérez"}}' \
  --account abogado@example.com \
  --grant-id grant-uuid-aqui
```

Sin atestación válida, recibirás:
```
GOOGLE_HARDENING_REQUIRED: Attestation file not found
Native mode is prepare-only. Automatic execution is blocked.
```

## Migración desde RC.7

Si vienes de RC.7, el sistema puede migrar automáticamente tu estado:

```bash
# Verificar si hay estado legado
node scripts/olw.mjs google-doctor --root ./mi-firma

# Migrar estado (reversible)
node scripts/olw.mjs migrate-google-state --root ./mi-firma

# Verificar migración
node scripts/doctor.mjs ./mi-firma
```

La migración es reversible:

```bash
node scripts/olw.mjs revert-google-migration --root ./mi-firma
```

## Seguridad y cumplimiento

### Qué NO hace el sistema

- ❌ Hermes nunca ve credenciales Google
- ❌ No hay auth compartido entre proveedores
- ❌ No se ejecutan acciones Google sin atestación
- ❌ No se almacenan secretos en el perfil Hermes
- ❌ No se permite ejecución automática sin aprobación humana

### Qué SÍ hace el sistema

- ✅ Filtra credenciales del entorno Hermes
- ✅ Aísla cada proveedor en su propio auth
- ✅ Requiere atestación NemoClaw para automatización
- ✅ Genera receipts idempotentes de cada ejecución
- ✅ Mantiene estado Google fuera del perfil Hermes
- ✅ Permite migración reversible desde versiones anteriores

## Troubleshooting

### "GOOGLE_HARDENING_REQUIRED"

**Causa**: Falta atestación NemoClaw válida.

**Solución**: 
1. Verifica que existe `state/nemoclaw-attestation.json`
2. Verifica que no ha expirado
3. Si no tienes NemoClaw, usa modo manual (prepare-only)

### "Shared auth global detected"

**Causa**: Existe `shared-auth.json` en el perfil.

**Solución**:
```bash
rm ./mi-firma/profiles/open-legal-workbench/state/shared-auth.json
```

### "Attestation expired"

**Causa**: La atestación NemoClaw expiró.

**Solución**: Renueva la atestación del sandbox NemoClaw.

### "LibreOffice not found"

**Causa**: LibreOffice no está instalado o no está en PATH.

**Solución**:
1. Instala LibreOffice desde https://www.libreoffice.org/
2. O configura la ruta manualmente:
```bash
export OLW_SOFFICE=/Applications/LibreOffice.app/Contents/MacOS/soffice
```

### "Poppler tools not found"

**Causa**: Falta pdftotext, pdftoppm o pdfinfo.

**Solución**:
```bash
# macOS
brew install poppler

# Ubuntu/Debian
sudo apt-get install poppler-utils

# Windows
# Descarga desde https://github.com/oschwartz10612/poppler-windows/releases
```

## Soporte

Para más información:
- [QUICKSTART.md](./QUICKSTART.md) - Guía rápida
- [TROUBLESHOOTING.md](./manuals/TROUBLESHOOTING.md) - Solución de problemas avanzada
- [SECURITY-ARCHITECTURE.md](./SECURITY-ARCHITECTURE.md) - Arquitectura de seguridad
- [SKILL-FACTORY.md](./SKILL-FACTORY.md) - Fábrica de skills

## Ejemplos completos

Ver `examples/` para casos de uso completos:
- `examples/contrato-servicios/` - Contrato de servicios profesionales
- `examples/nomina/` - Cálculo de nómina
- `examples/contrato-arrendamiento/` - Contrato de arrendamiento
