$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
$venvPath = Join-Path $repoRoot "data\venvs\qwen3-tts"
$pythonPath = Join-Path $venvPath "Scripts\python.exe"

if (-not (Test-Path $pythonPath)) {
  $pyLauncher = Get-Command py -ErrorAction SilentlyContinue
  if ($pyLauncher) {
    & py -3.12 -m venv $venvPath
  } else {
    $pythonCommand = Get-Command python -ErrorAction Stop
    & $pythonCommand.Source -m venv $venvPath
  }
}

if (-not (Test-Path $pythonPath)) {
  throw "Could not create the Qwen environment. Install Python 3.12, then run this script again."
}

Write-Host "Installing Qwen3-TTS in an isolated Python environment..."
& $pythonPath -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "Could not update pip." }
$cudaCheck = & $pythonPath -c "import torch; raise SystemExit(0 if torch.cuda.is_available() else 1)" 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "Installing the CUDA 13.0 PyTorch build for Blackwell GPUs..."
  & $pythonPath -m pip install --upgrade --force-reinstall torch torchaudio --index-url https://download.pytorch.org/whl/cu130
  if ($LASTEXITCODE -ne 0) { throw "Could not install CUDA-enabled PyTorch. Check that the NVIDIA driver is up to date." }
}
& $pythonPath -m pip install --upgrade qwen-tts librosa
if ($LASTEXITCODE -ne 0) { throw "Could not install Qwen3-TTS dependencies." }

$runtime = & $pythonPath -c "import torch; import qwen_tts; print('Python:', __import__('sys').version.split()[0]); print('PyTorch:', torch.__version__); print('CUDA available:', torch.cuda.is_available()); print('GPU:', torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'none')"
$runtime | ForEach-Object { Write-Host $_ }
if ($LASTEXITCODE -ne 0) { throw "Qwen3-TTS failed its import check." }
$cudaCheck = & $pythonPath -c "import torch; raise SystemExit(0 if torch.cuda.is_available() else 1)" 2>$null
if ($LASTEXITCODE -ne 0) {
  throw "Qwen3-TTS installed, but this PyTorch build cannot see CUDA. Install a CUDA-enabled PyTorch build in $pythonPath before using the Qwen models."
}

Write-Host "Qwen3-TTS is ready. The 0.6B and 1.7B model files download locally when each is first selected and played."
