# Centro Médico — Care implementation

Deployment and extension of **CARE** (open source EMR + hospital management, Digital Public Good)
for a medical center. Two sibling repositories, each with its own git history:

```
Centro-Medico/            <- this workspace (config only, no application code)
├── backend/              -> care        (Django 6.0 · Python 3.13 · PostgreSQL 16 · Redis 6)
└── frontend/             -> care_fe     (React 19 · Vite · TypeScript)
```

Upstream: `ohcnetwork/care` and `ohcnetwork/care_fe`.

**The rule that decides everything:** features go in a **plugin**, not in the core. A fork of
`care/` core is a maintenance debt that grows with every upstream release.

## 1. Backend extension model (plugins)

CARE loads Django apps declared in `backend/plug_config.py`:

```python
from plugs.manager import PlugManager
from plugs.plug import Plug

my_plugin = Plug(
    name="my_plugin",
    package_name="git+https://github.com/<org>/<plugin>.git",
    version="@v1.0.0",
    configs={"SERVICE_API_KEY": "..."},
)

plugs = [my_plugin]
manager = PlugManager(plugs)
```

- Plugin URLs are mounted automatically under `/api/<plugin-name>/`.
- Config precedence: `plug_config.py` > environment variables > plugin defaults.
- Start a new plugin from `ohcnetwork/care-plugin-cookiecutter` — a normal Django app
  (models, views, urls inside the plugin folder).
- Local development: `pip install -e /path/to/plugin`, and `pip install -e /path/to/care`
  when the plugin needs to inherit core components.

## 2. Backend commands

Docker (preferred):

| Task | Command |
|---|---|
| first setup | `cp .env.example .env` |
| start all services | `make up` |
| build images | `make build` |
| migrate | `make migrate` |
| new migration | `make makemigrations` |
| fixtures / dummy data | `make load-fixtures` |
| **focused test** | `make test path="care.users"` |
| full suite (only before delivery) | `make test` |
| lint + autofix | `make ruff-fix-all` |
| logs | `make logs` |
| stop | `make down` |

Without Docker (python 3.13 venv + local Postgres/Redis):

```bash
pipenv run python manage.py migrate
pipenv run python manage.py test care.users --keepdb --parallel
pipenv run ruff check --fix .
pipenv run ruff format .
```

## 3. Frontend

`care_fe` uses **npm**, not pnpm — the scripts call `npm run` internally.

| Task | Command |
|---|---|
| dev server | `npm run dev` |
| build | `npm run build` |
| unit tests | `npm run test:unit` (node test runner over `plugins/**/*.test.ts`) |
| e2e | `npm run playwright:test` |
| e2e with UI | `npm run playwright:test:ui` |

The frontend consumes a runtime plug configuration (`src/Utils/plugConfig.ts`); backend plugins
surface as API routes under `/api/<plugin>/`, which the frontend calls.

## 4. Do not

- **Do not edit `backend/care/` core to add a feature.** Write a plugin in `plug_config.py`.
- **Do not hand-edit migrations.** `make makemigrations` / `make migrate` only.
- **Do not run `docker compose down -v`** — it deletes the database volume.
- **Do not use pnpm in `frontend/`.** The scripts are wired to npm.
- **Do not run the full suite for a narrow change.** `make test path="<app>"` first.
- **Python must be 3.13.x exactly** (`requires-python == "3.13.*"`). 3.12 and 3.14 are not supported.
- **Do not commit `.env`**, credentials, or fixtures containing real patient data.

## 5. Skills pack (OpenCode)

Active packs: `core python react-next`

```bash
skills-pack on core python react-next   # re-activate from the workspace root
skills-pack status
```

Packs are machine-local symlinks; they live in `~/.config/opencode/packs` and are gitignored here.
