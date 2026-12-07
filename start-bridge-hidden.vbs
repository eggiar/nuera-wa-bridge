Option Explicit
Dim fso, shell, scriptDir, cmd
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = scriptDir
cmd = "node """ & scriptDir & "\src\supervisor.js"""
shell.Run cmd, 0, False
