Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

appDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Start Ollama silently if not running
ollamaPath = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Programs\Ollama\ollama.exe"
If fso.FileExists(ollamaPath) Then
    On Error Resume Next
    WshShell.Run """" & ollamaPath & """ serve", 0, False
    On Error GoTo 0
End If

WScript.Sleep 2000

' Install npm deps if needed
If Not fso.FolderExists(appDir & "\node_modules") Then
    WshShell.Run "cmd /c cd /d """ & appDir & """ && npm install", 0, True
End If

' Start the Node server hidden, restart if it crashes
Do
    Set nodeProc = WshShell.Exec("cmd /c cd /d """ & appDir & """ && node server.js")
    Do While nodeProc.Status = 0
        WScript.Sleep 5000
    Loop
    WScript.Sleep 3000
Loop
