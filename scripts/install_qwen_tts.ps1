# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
param([switch]$Expressive, [switch]$FrenchVoices, [switch]$Designed)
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
if ($Designed) {
  & $pythonPath (Join-Path $PSScriptRoot "prepare_designed_voices.py")
  if ($LASTEXITCODE -ne 0) { throw "The expressive French VoiceDesign GPU check failed; automatic voices have not been changed." }
  Write-Host "VoiceDesign profiles are verified and available in voice settings. Existing sessions keep their saved recording; established expressive presets remain the preferred default."
}
if ($FrenchVoices) {
  & $pythonPath -m pip install edge-tts
  if ($LASTEXITCODE -ne 0) { throw "Could not install the one-time reference preparation dependency." }
  & $pythonPath (Join-Path $PSScriptRoot "prepare_french_voices.py")
  if ($LASTEXITCODE -ne 0) { throw "Could not prepare the francophone references." }
  Write-Host "Francophone references are ready. Qwen activity synthesis runs locally; direct emotion instructions require CustomVoice instead."
}
if ($Expressive) {
  $env:HF_HOME = Join-Path $repoRoot "data\models\qwen3-tts\huggingface"
  $env:HUGGINGFACE_HUB_CACHE = Join-Path $env:HF_HOME "hub"
  Push-Location $repoRoot
  try {
    & $pythonPath -c "from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice')"
    if ($LASTEXITCODE -ne 0) { throw "Could not download the expressive CustomVoice model." }
    & $pythonPath -c "import sys,pathlib,json; sys.path.insert(0,'scripts'); from tts_engine import run_qwen; root=pathlib.Path('data/audio/listening'); root.mkdir(parents=True,exist_ok=True); run_qwen('Bonjour, je suis vraiment contente de vous retrouver !','qwen-custom-vivian',1.0,str(root/'expressive-setup-check.wav'),'gpu','qwen-1.7b','Sound happy, warm and enthusiastic.'); pathlib.Path('data/models/qwen3-tts/custom-voice-ready.json').write_text(json.dumps({'model':'Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice','verified':True}))"
    if ($LASTEXITCODE -ne 0) { throw "The expressive GPU speech check failed; default voices have not been changed." }
    Write-Host "Expressive multilingual presets are available. Their native timbres are Chinese or English, so French may retain an accent. Use -Designed for emotion-directed French profiles; -FrenchVoices adds optional reference clones."
  } finally { Pop-Location }
}
