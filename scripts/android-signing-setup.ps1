<#
.SYNOPSIS
    Crea la llave para firmar el APK de Android y la sube a GitHub como secretos. Se corre una sola vez.

.DESCRIPTION
    1. Crea la llave (bedrock-atlas-release.jks) con el keytool de Android Studio y una contraseña
       fuerte al azar, en una carpeta que tú eliges (fuera del repositorio).
    2. Guarda junto a la llave un archivo de texto con el alias y la contraseña.
    3. Sube los cuatro secretos que usa .github/workflows/release.yml:
       ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS y ANDROID_KEY_PASSWORD,
       y la huella de la llave en la variable ANDROID_CERT_SHA256. Si ya hay secretos, avisa y pide
       confirmación antes de reemplazarlos.
       Con la herramienta gh si está instalada y con sesión; si no, te guía para pegarlos en la
       página de GitHub (copia cada valor al portapapeles, uno por uno).

    Nunca muestra las contraseñas en pantalla. Si ya hay una llave en la carpeta elegida, usa esa y
    no crea otra: así puedes volver a correrlo para subir los secretos otra vez.

    Desde la carpeta del repositorio, en PowerShell:
        powershell -ExecutionPolicy Bypass -File .\scripts\android-signing-setup.ps1

    Ver docs/release.md.

.PARAMETER Folder
    Dónde guardar la llave. Si no se da, pregunta (sugiere Bedrock Atlas\Firma de Android en tu carpeta
    de usuario, que OneDrive no sube).

.PARAMETER Repo
    El repositorio de GitHub (dueño/nombre). Si no se da, sale del remoto "origin".
#>
param(
    [string]$Folder,
    [string]$Repo
)

$KeystoreName = 'bedrock-atlas-release.jks'
$PasswordsName = 'bedrock-atlas-release-claves.txt'
$KeyAlias = 'bedrock-atlas'
$FingerprintVariable = 'ANDROID_CERT_SHA256'

function Write-Step([string]$Text) {
    Write-Host ''
    Write-Host $Text -ForegroundColor Cyan
}

function Write-Warn([string]$Text) {
    Write-Host $Text -ForegroundColor Yellow
}

function Find-Keytool {
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += (Join-Path $env:JAVA_HOME 'bin\keytool.exe') }
    $candidates += (Join-Path $env:ProgramFiles 'Android\Android Studio\jbr\bin\keytool.exe')
    if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Android Studio\jbr\bin\keytool.exe') }
    foreach ($path in $candidates) {
        if ($path -and (Test-Path -LiteralPath $path -PathType Leaf)) { return $path }
    }
    $onPath = Get-Command keytool -ErrorAction SilentlyContinue
    if ($onPath) { return $onPath.Source }
    return $null
}

# 32 letras y números al azar (unos 190 bits). Sin símbolos, para que ninguna herramienta los
# confunda con opciones o los cambie al pasarlos.
function New-StrongPassword([int]$Length = 32) {
    $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $chars = New-Object System.Text.StringBuilder
    $buffer = New-Object byte[] 1
    try {
        while ($chars.Length -lt $Length) {
            $rng.GetBytes($buffer)
            # 248 = 4 × 62: descartar lo de arriba evita que unas letras salgan más que otras.
            if ($buffer[0] -lt 248) { [void]$chars.Append($alphabet[$buffer[0] % 62]) }
        }
    } finally {
        $rng.Dispose()
    }
    return $chars.ToString()
}

function Get-DefaultFolder {
    # Ni OneDrive ni Documentos (que OneDrive también puede subir): quien entrara a esa nube tendría la
    # llave y su contraseña juntas.
    return (Join-Path $env:USERPROFILE 'Bedrock Atlas\Firma de Android')
}

function Get-FullPath([string]$Path) {
    return [System.IO.Path]::GetFullPath($Path).TrimEnd('\')
}

function Test-InsideFolder([string]$Path, [string]$Parent) {
    $p = (Get-FullPath $Path) + '\'
    $root = (Get-FullPath $Parent) + '\'
    return $p.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)
}

function Get-RepoSlug([string]$RemoteUrl) {
    if ($RemoteUrl -match 'github\.com[:/]+([^/]+)/([^/]+?)(\.git)?/?$') { return "$($Matches[1])/$($Matches[2])" }
    return $null
}

function Write-PasswordsFile([string]$Path, [string]$Alias, [string]$Password, [string]$Fingerprint) {
    $lines = @(
        '# Bedrock Atlas: firma del APK de Android.'
        "# Creada el $(Get-Date -Format 'yyyy-MM-dd') en $env:COMPUTERNAME."
        '#'
        '# Copia estos datos a tu administrador de contraseñas y borra este archivo: quien tenga la llave'
        "# ($KeystoreName) y la contraseña puede firmar versiones falsas de la app."
        '# De la llave guarda una copia sin conexión (por ejemplo en una memoria USB), sin la contraseña.'
        '# Para volver a correr el script, pon otra vez este archivo junto a la llave.'
        '# Si los pierdes, las versiones nuevas del APK no se van a poder instalar encima de la app que'
        '# ya está en los teléfonos: habría que desinstalarla y se perdería lo que no esté sincronizado.'
        '# No lo subas al repositorio ni lo compartas.'
        '#'
        '# La contraseña de la llave y la del almacén son la misma (así lo pide el formato PKCS12).'
        "ANDROID_KEY_ALIAS=$Alias"
        "ANDROID_KEYSTORE_PASSWORD=$Password"
        "ANDROID_KEY_PASSWORD=$Password"
        "SHA256=$Fingerprint"
    )
    $utf8 = New-Object System.Text.UTF8Encoding($true)
    [System.IO.File]::WriteAllLines($Path, [string[]]$lines, $utf8)
}

function Read-PasswordsFile([string]$Path) {
    $values = @{}
    foreach ($line in [System.IO.File]::ReadAllLines($Path)) {
        if ($line -match '^\s*([A-Z0-9_]+)=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim() }
    }
    return $values
}

# Corre keytool con la contraseña en una variable de entorno (-storepass:env), no en la línea de
# comandos, y la borra al terminar.
function Invoke-Keytool([string]$Keytool, [string]$Password, [string[]]$Arguments) {
    $env:BEDROCK_ATLAS_SIGNING_PASSWORD = $Password
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $Keytool @Arguments -storepass:env BEDROCK_ATLAS_SIGNING_PASSWORD 2>$null
        return [pscustomobject]@{ Code = $LASTEXITCODE; Output = $output }
    } finally {
        $ErrorActionPreference = $previous
        Remove-Item Env:BEDROCK_ATLAS_SIGNING_PASSWORD -ErrorAction SilentlyContinue
    }
}

function Get-KeystoreFingerprint([string]$Keytool, [string]$KeystorePath, [string]$Alias, [string]$Password) {
    $result = Invoke-Keytool $Keytool $Password @('-list', '-v', '-keystore', $KeystorePath, '-alias', $Alias)
    if ($result.Code -ne 0) { return $null }
    foreach ($line in $result.Output) {
        if ("$line" -match 'SHA256:\s*([0-9A-F:]+)') { return $Matches[1] }
    }
    return $null
}

function New-ReleaseKeystore([string]$Keytool, [string]$KeystorePath, [string]$Alias, [string]$Password) {
    # El nombre del certificado es solo informativo; no hace falta poner datos personales.
    $arguments = @(
        '-genkeypair', '-keystore', $KeystorePath, '-storetype', 'PKCS12', '-alias', $Alias,
        '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000', '-dname', 'CN=Bedrock Atlas',
        '-keypass:env', 'BEDROCK_ATLAS_SIGNING_PASSWORD'
    )
    $result = Invoke-Keytool $Keytool $Password $arguments
    if ($result.Code -ne 0 -or -not (Test-Path -LiteralPath $KeystorePath -PathType Leaf)) {
        throw 'keytool no pudo crear la llave.'
    }
}

function Get-SecretValues([string]$KeystorePath, [hashtable]$Passwords) {
    return [ordered]@{
        ANDROID_KEYSTORE_BASE64   = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($KeystorePath))
        ANDROID_KEYSTORE_PASSWORD = $Passwords['ANDROID_KEYSTORE_PASSWORD']
        ANDROID_KEY_ALIAS         = $Passwords['ANDROID_KEY_ALIAS']
        ANDROID_KEY_PASSWORD      = $Passwords['ANDROID_KEY_PASSWORD']
    }
}

function Test-GhReady {
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { return 'missing' }
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & gh auth status *> $null
        if ($LASTEXITCODE -ne 0) { return 'logged-out' }
    } finally {
        $ErrorActionPreference = $previous
    }
    return 'ready'
}

# Antes de tocar los secretos: con otra llave, nadie podría instalar la versión nueva encima de la que
# ya tiene. Devuelve $true si se puede seguir.
function Confirm-SigningKey([string]$Repository, [string]$Fingerprint, [bool]$UseGh) {
    Write-Host ''
    if ($UseGh) {
        $names = @(& gh secret list --repo $Repository --json name --jq '.[].name')
        if ($LASTEXITCODE -ne 0) {
            Write-Warn 'No pude revisar si el repositorio ya tiene los secretos de la firma.'
        } elseif (-not ($names -match '^ANDROID_KEY')) {
            return $true
        } else {
            Write-Warn 'El repositorio ya tiene los secretos de la firma, y se van a reemplazar.'
        }
        $published = & gh variable get $FingerprintVariable --repo $Repository 2>$null
        if ($LASTEXITCODE -ne 0) { $published = $null }
        if (-not $published) {
            Write-Warn "No está la variable $FingerprintVariable, así que no puedo saber si es la misma llave."
        } elseif (("$published" -replace '[^0-9A-Fa-f]', '') -eq ($Fingerprint -replace '[^0-9A-Fa-f]', '')) {
            Write-Host 'Esta llave es la misma de las versiones publicadas.'
        } else {
            Write-Warn '¡CUIDADO! Esta llave NO es la de las versiones publicadas:'
            Write-Warn "  la publicada: $published"
        }
    } else {
        Write-Warn 'Si en GitHub ya están los secretos de la firma, vas a reemplazarlos.'
    }
    Write-Host "  la huella (SHA-256) de esta llave: $Fingerprint"
    Write-Warn 'Si no es la llave con la que se firmaron las versiones anteriores, la versión nueva del APK'
    Write-Warn 'no se podrá instalar encima de la app que ya está en los teléfonos.'
    $answer = Read-Host 'Escribe REEMPLAZAR para seguir, o presiona Enter para no tocar nada'
    return ("$answer".Trim() -eq 'REEMPLAZAR')
}

function Set-SecretsWithGh($Values, [string]$Repository, [string]$Fingerprint) {
    foreach ($name in $Values.Keys) {
        # --body=... va como un solo argumento: no pasa por la pantalla ni por un archivo.
        & gh secret set $name --repo $Repository "--body=$($Values[$name])"
        if ($LASTEXITCODE -ne 0) { return $false }
        Write-Host "  Listo: $name"
    }
    & gh variable set $FingerprintVariable --repo $Repository "--body=$Fingerprint"
    if ($LASTEXITCODE -eq 0) { Write-Host "  Listo: $FingerprintVariable (variable)" }
    else { Write-Warn "No pude guardar la variable $FingerprintVariable. Créala en GitHub con esta huella: $Fingerprint" }
    return $true
}

function Set-SecretsByHand($Values, [string]$Repository, [string]$Fingerprint) {
    $url = 'la página del repositorio en GitHub'
    if ($Repository) { $url = "https://github.com/$Repository/settings/secrets/actions" }
    Write-Host 'Vamos a pegarlos a mano en GitHub:'
    Write-Host "  1. Abre $url"
    Write-Host '     (en el repositorio: Settings → Secrets and variables → Actions).'
    Write-Host '  2. Para cada uno: «New repository secret», escribe el nombre, pega el valor (Ctrl+V) y «Add secret».'
    if ($Repository) {
        $open = Read-Host '¿Abro esa página en el navegador? (s/n)'
        if ($open -match '^[sS]') { Start-Process $url }
    }
    foreach ($name in $Values.Keys) {
        Write-Host ''
        [void](Read-Host "Presiona Enter para copiar el valor de $name al portapapeles")
        Set-Clipboard -Value $Values[$name]
        Write-Host "Copiado. En GitHub ponle de nombre $name, pégalo y guárdalo." -ForegroundColor Green
    }
    [void](Read-Host 'Cuando hayas guardado los cuatro, presiona Enter para limpiar el portapapeles')
    Set-Clipboard -Value ' '
    Write-Host ''
    Write-Host 'Por último, en esa misma página, en la pestaña «Variables»: «New repository variable» con el nombre'
    Write-Host "$FingerprintVariable y este valor (es público):"
    Write-Host "  $Fingerprint"
}

function Invoke-SigningSetup {
    $repoRoot = Get-FullPath (Join-Path $PSScriptRoot '..')

    Write-Host 'Bedrock Atlas: llave para firmar el APK de Android' -ForegroundColor Cyan
    Write-Host 'Se hace una sola vez. La llave identifica tu app: cada versión nueva del APK tiene que'
    Write-Host 'ir firmada con la misma para poder instalarse encima de la anterior.'

    $keytool = Find-Keytool
    if (-not $keytool) {
        Write-Warn 'No encontré keytool. Instala Android Studio (trae Java en su carpeta jbr) o define JAVA_HOME, y vuelve a correr esto.'
        exit 1
    }

    # ------------------------------------------------------------ carpeta
    $target = $Folder
    if (-not $target) {
        $suggested = Get-DefaultFolder
        Write-Step '¿Dónde guardo la llave?'
        Write-Host 'Que sea fuera del repositorio y de carpetas que se suban a una nube. Enter para usar la sugerida:'
        Write-Host "  $suggested"
        $answer = (Read-Host 'Carpeta').Trim().Trim('"')
        $target = $suggested
        if ($answer) { $target = $answer }
    }
    $target = Get-FullPath $target
    if (Test-InsideFolder $target $repoRoot) {
        Write-Warn "Esa carpeta está dentro del repositorio ($repoRoot). Elige otra: la llave nunca debe subirse."
        exit 1
    }
    New-Item -ItemType Directory -Force -Path $target | Out-Null
    $keystorePath = Join-Path $target $KeystoreName
    $passwordsPath = Join-Path $target $PasswordsName

    # ------------------------------------------------------------ llave
    $hasKeystore = Test-Path -LiteralPath $keystorePath -PathType Leaf
    $hasPasswords = Test-Path -LiteralPath $passwordsPath -PathType Leaf
    if ($hasKeystore -and -not $hasPasswords) {
        Write-Warn "Ya hay una llave en $keystorePath pero no está $PasswordsName. No la toco ni creo otra encima."
        Write-Warn 'Pon el archivo de claves junto a la llave, o elige otra carpeta si de verdad quieres empezar de cero.'
        exit 1
    }
    if ($hasPasswords -and -not $hasKeystore) {
        Write-Warn "Está $PasswordsName pero no la llave. Pon la llave junto a ese archivo o elige otra carpeta."
        exit 1
    }
    if ($hasKeystore) {
        Write-Step 'Ya hay una llave en esa carpeta: uso esa y no creo otra.'
    } else {
        Write-Step 'Creando la llave (tarda unos segundos)…'
        $password = New-StrongPassword
        New-ReleaseKeystore $keytool $keystorePath $KeyAlias $password
        $fingerprint = Get-KeystoreFingerprint $keytool $keystorePath $KeyAlias $password
        Write-PasswordsFile $passwordsPath $KeyAlias $password $fingerprint
        $password = $null
        Write-Host "  Llave:  $keystorePath"
        Write-Host "  Claves: $passwordsPath"
        if ($fingerprint) { Write-Host "  Huella (SHA-256): $fingerprint" }
    }
    $passwords = Read-PasswordsFile $passwordsPath
    foreach ($name in @('ANDROID_KEY_ALIAS', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_PASSWORD')) {
        if (-not $passwords[$name]) {
            Write-Warn "Al archivo $PasswordsName le falta $name."
            exit 1
        }
    }
    $fingerprint = Get-KeystoreFingerprint $keytool $keystorePath $passwords['ANDROID_KEY_ALIAS'] $passwords['ANDROID_KEYSTORE_PASSWORD']
    if (-not $fingerprint) {
        Write-Warn 'La contraseña del archivo de claves no abre la llave. Revisa que sean el par correcto.'
        exit 1
    }

    Write-Host ''
    Write-Warn '¡IMPORTANTE! No dejes juntas la llave y su contraseña. Al terminar:'
    Write-Warn "  1. Copia lo que dice $PasswordsName a tu administrador de contraseñas y borra ese archivo."
    Write-Warn '  2. Guarda una copia de la llave sin conexión (por ejemplo en una memoria USB), sin la contraseña.'
    Write-Warn 'Si se pierden, las versiones nuevas del APK no se podrán instalar encima de la app de los'
    Write-Warn 'teléfonos: habría que desinstalarla y se perdería lo que no esté sincronizado. No las subas al'
    Write-Warn 'repositorio ni se las mandes a nadie.'

    # ------------------------------------------------------------ secretos
    $repository = $Repo
    if (-not $repository) {
        $remote = & git -C $repoRoot remote get-url origin
        $repository = Get-RepoSlug "$remote"
    }
    $gh = Test-GhReady
    $useGh = ($gh -eq 'ready') -and [bool]$repository
    if (-not (Confirm-SigningKey $repository $fingerprint $useGh)) {
        Write-Step 'No cambié nada en GitHub.'
        return
    }
    $values = Get-SecretValues $keystorePath $passwords

    Write-Step "Subiendo los secretos a GitHub ($repository)…"
    $done = $false
    if ($useGh) {
        $done = Set-SecretsWithGh $values $repository $fingerprint
        if (-not $done) { Write-Warn 'gh no pudo subir los secretos (¿tu cuenta puede cambiar la configuración del repositorio?).' }
    } elseif ($gh -eq 'missing') {
        Write-Host 'No está instalada la herramienta gh de GitHub. Para la próxima vez (opcional):'
        Write-Host '  winget install GitHub.cli'
        Write-Host '  (abre otra ventana de PowerShell) gh auth login'
        Write-Host 'Con eso, volver a correr este script sube los secretos solo, con la misma llave.'
    } elseif ($gh -eq 'logged-out') {
        Write-Host 'gh está instalada pero sin sesión. Corre «gh auth login» y vuelve a correr este script,'
        Write-Host 'o sigue aquí y los pegas a mano.'
    }
    if (-not $done) { Set-SecretsByHand $values $repository $fingerprint }
    $values = $null

    Write-Step 'Listo.'
    Write-Host 'La próxima vez que subas un tag v* (docs/release.md), GitHub Actions arma el APK firmado'
    Write-Host 'y lo sube al borrador de la versión junto al instalador de Windows.'
}

# Con ". .\scripts\android-signing-setup.ps1" solo se cargan las funciones (para probarlas).
if ($MyInvocation.InvocationName -ne '.') { Invoke-SigningSetup }
