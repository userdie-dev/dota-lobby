param([int]$x, [int]$y, [int]$amount)
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class MouseInput {
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, int data, UIntPtr extra);
}
"@
[MouseInput]::SetCursorPos($x,$y) | Out-Null
[MouseInput]::mouse_event(0x0800,0,0,$amount,[UIntPtr]::Zero)
