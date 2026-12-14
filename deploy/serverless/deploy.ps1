[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$GcpProjectId,

    [string]$Region = "asia-southeast1",
    [string]$ServiceName = "campusflow-api",
    [string]$ArtifactRepository = "campusflow",
    [switch]$DeployApi,
    [switch]$DeployFrontend
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    throw "gcloud CLI is not installed or not on PATH."
}

if ($DeployApi) {
    gcloud config set project $GcpProjectId
    gcloud builds submit backend --tag "$Region-docker.pkg.dev/$GcpProjectId/$ArtifactRepository/$ServiceName"
    gcloud run deploy $ServiceName `
        --image "$Region-docker.pkg.dev/$GcpProjectId/$ArtifactRepository/$ServiceName" `
        --region $Region `
        --platform managed `
        --allow-unauthenticated `
        --port 8080
}

if ($DeployFrontend) {
    if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) {
        throw "Vercel CLI is not installed or not on PATH."
    }
    Push-Location (Join-Path $PSScriptRoot "..\..\frontend")
    try {
        vercel deploy --prod
    }
    finally {
        Pop-Location
    }
}

if (-not $DeployApi -and -not $DeployFrontend) {
    Write-Host "No deployment selected. Use -DeployApi and/or -DeployFrontend after configuring secrets and project access."
}
