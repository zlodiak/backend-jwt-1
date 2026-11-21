try {
    Invoke-WebRequest -Uri "https://download.microsoft.com/download/7/8/1/781CC338-C3A5-40A0-B746-660A7E3C47AB/win32release.zip" -OutFile "redis.zip" -UseBasicParsing
} catch {
    Write-Host "Mirror 1 failed, trying mirror 2..."
    try {
        Invoke-WebRequest -Uri "https://files-1.githubusercontent.com/microsoftarchive/redis/master/redis-3.0.504-x64.zip" -OutFile "redis.zip" -UseBasicParsing
    } catch {
        Write-Host "Mirror 2 failed: $_"
    }
}
Write-Host "Done"
