<<<<<<< HEAD

# FactoryMind AI — Sprint 1

FactoryMind AI is a modular AI intelligence platform for monitoring data, detecting anomalies,
investigating likely causes, and recommending evidence-backed actions across domains.
Computer vision is an optional adapter, not a requirement for the core platform.

## Stage 1: Repository and environment setup

### Prerequisites

- Git
- Python 3.12.x (recommended for dependency compatibility)
- VS Code
- PostgreSQL will be configured in a later stage.

### Windows PowerShell commands

```powershell
mkdir factorymind-ai
cd factorymind-ai
git init
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
```

If PowerShell blocks activation, use this for the current terminal only:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Copy the starter files into this repository, then install dependencies:

```powershell
python -m pip install -r requirements.txt
python --version
python -m pip --version
python -m pip check
```

Expected:

- Python reports `3.12.x`.
- `pip check` reports `No broken requirements found.`

### VS Code

1. Open this folder in VS Code: `code .`
2. Install/select the Python extension if needed.
3. Press `Ctrl+Shift+P`.
4. Run `Python: Select Interpreter`.
5. Select `.venv\Scripts\python.exe`.
6. Open a new terminal and confirm the environment is active.

### Environment file

Copy `.env.example` to `.env` after the repository is created:

```powershell
Copy-Item .env.example .env
```

Do not put real passwords or API keys in Git. The `.env` file is ignored by `.gitignore`.

## Stage 1 validation

Run:

```powershell
python --version
python -m pip check
git status --short
```

# Stop here and confirm these results before proceeding to Stage 2 (event schemas and synthetic data generator).

# Factory_Mind-AI

> > > > > > > eb132d29d9b10a4bd031e6c388ff61e8166089e6
