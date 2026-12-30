"""Is somebody playing right now? True when the window in front is a game: it fills the screen or lives in a games folder."""
import ctypes
import os
import re
from ctypes import wintypes

GAMES = re.compile(r"\\steamapps\\common\\(?!wallpaper_engine)|\\Epic Games\\(?!Launcher)|\\XboxGames\\|\\Riot Games\\|\\Roblox\\|\\CornerTable\\", re.I)
NO_GAMES = re.compile(r"\\(explorer|chrome|msedge|firefox|brave|opera|vlc|claude|chatgpt|lockapp|wallpaper64|wallpaper32|powerpnt)\.exe$", re.I)


def playing():
    if os.name != "nt":
        return False
    user, kernel = ctypes.windll.user32, ctypes.windll.kernel32
    user.GetForegroundWindow.restype = wintypes.HWND
    kernel.OpenProcess.restype = wintypes.HANDLE
    window = user.GetForegroundWindow()
    if not window:
        return False
    pid = wintypes.DWORD()
    user.GetWindowThreadProcessId(wintypes.HWND(window), ctypes.byref(pid))
    process = kernel.OpenProcess(0x1000, False, pid.value)
    if not process:
        return False
    path, size = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
    known = kernel.QueryFullProcessImageNameW(wintypes.HANDLE(process), 0, path, ctypes.byref(size))
    kernel.CloseHandle(wintypes.HANDLE(process))
    if not known or NO_GAMES.search(path.value):
        return False
    if GAMES.search(path.value):
        return True
    box = wintypes.RECT()
    user.GetWindowRect(wintypes.HWND(window), ctypes.byref(box))
    return box.right - box.left >= user.GetSystemMetrics(0) and box.bottom - box.top >= user.GetSystemMetrics(1) and not user.IsZoomed(wintypes.HWND(window))


if __name__ == "__main__":
    print("playing" if playing() else "free")
