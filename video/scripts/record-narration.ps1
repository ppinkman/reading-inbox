$ErrorActionPreference = 'Stop'
$videoRoot = Split-Path -Parent $PSScriptRoot
$timelinePath = Join-Path $videoRoot 'src/timeline.json'
$timeline = Get-Content -LiteralPath $timelinePath -Raw -Encoding UTF8 | ConvertFrom-Json
$audioCache = Join-Path $videoRoot '.cache/narration'
New-Item -ItemType Directory -Path $audioCache -Force | Out-Null

Add-Type -AssemblyName System.Speech
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(
    24000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
)
try {
    $voice.SelectVoice('Microsoft Zira Desktop')
    for ($i = 0; $i -lt $timeline.cues.Count; $i++) {
        $cue = $timeline.cues[$i]
        $nextTime = if ($i + 1 -lt $timeline.cues.Count) { $timeline.cues[$i + 1].at } else { $timeline.duration }
        $seconds = $nextTime - $cue.at - 0.25
        $file = Join-Path $audioCache ('{0:D2}.wav' -f $i)
        $line = if ($cue.spoken) { $cue.spoken } else { $cue.text }
        for ($rate = 0; $rate -le 5; $rate++) {
            $voice.Rate = $rate
            $voice.SetOutputToWaveFile($file, $format)
            $voice.Speak($line)
            $voice.SetOutputToNull()
            if (((Get-Item -LiteralPath $file).Length - 44) / 48000 -le $seconds) { break }
        }
    }
}
finally {
    $voice.Dispose()
}

& python (Join-Path $PSScriptRoot 'assemble-audio.py')
exit $LASTEXITCODE
