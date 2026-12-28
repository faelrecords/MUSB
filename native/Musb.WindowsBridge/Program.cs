using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using Windows.Devices.Bluetooth;
using Windows.Devices.Enumeration;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace Musb.WindowsBridge
{
    internal static class BluetoothService
    {
        public static List<object> ConnectedDevices()
        {
            Dictionary<string, object> connected = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            AddConnected(connected, BluetoothDevice.GetDeviceSelectorFromPairingState(true));
            AddConnected(connected, BluetoothLEDevice.GetDeviceSelectorFromPairingState(true));
            return new List<object>(connected.Values);
        }

        private static void AddConnected(Dictionary<string, object> result, string selector)
        {
            string[] requested = { "System.Devices.Aep.IsConnected", "System.Devices.Aep.ContainerId" };
            DeviceInformationCollection devices = DeviceInformation.FindAllAsync(selector, requested).AsTask().GetAwaiter().GetResult();
            foreach (DeviceInformation device in devices)
            {
                object value;
                if (!device.Properties.TryGetValue("System.Devices.Aep.IsConnected", out value) || !(value is bool) || !(bool)value) continue;
                string containerId = "";
                if (device.Properties.TryGetValue("System.Devices.Aep.ContainerId", out value) && value != null) containerId = Convert.ToString(value);
                Dictionary<string, object> item = new Dictionary<string, object>();
                item["id"] = containerId;
                item["name"] = device.Name ?? "";
                result[String.IsNullOrWhiteSpace(containerId) ? device.Id : containerId] = item;
            }
        }
    }

    internal enum EDataFlow { Render, Capture, All }
    internal enum ERole { Console, Multimedia, Communications }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    internal class MMDeviceEnumeratorComObject { }

    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDeviceEnumerator
    {
        int EnumAudioEndpoints(EDataFlow dataFlow, int stateMask, out object devices);
        int GetDefaultAudioEndpoint(EDataFlow dataFlow, ERole role, out IMMDevice device);
        int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice device);
        int RegisterEndpointNotificationCallback(IntPtr client);
        int UnregisterEndpointNotificationCallback(IntPtr client);
    }

    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IMMDevice
    {
        int Activate(ref Guid iid, int classContext, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object instance);
        int OpenPropertyStore(int access, out IntPtr properties);
        int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
        int GetState(out int state);
    }

    [ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioSessionManager2
    {
        int GetAudioSessionControl(ref Guid sessionGuid, int flags, out IntPtr sessionControl);
        int GetSimpleAudioVolume(ref Guid sessionGuid, int flags, out IntPtr simpleVolume);
        int GetSessionEnumerator(out IAudioSessionEnumerator sessionEnumerator);
        int RegisterSessionNotification(IntPtr notification);
        int UnregisterSessionNotification(IntPtr notification);
        int RegisterDuckNotification([MarshalAs(UnmanagedType.LPWStr)] string sessionId, IntPtr notification);
        int UnregisterDuckNotification(IntPtr notification);
    }

    [ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioSessionEnumerator
    {
        int GetCount(out int count);
        int GetSession(int index, out IAudioSessionControl session);
    }

    [ComImport, Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioSessionControl
    {
        int GetState(out int state);
        int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string name, ref Guid context);
        int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string path);
        int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid context);
        int GetGroupingParam(out Guid groupingId);
        int SetGroupingParam(ref Guid groupingId, ref Guid context);
        int RegisterAudioSessionNotification(IntPtr client);
        int UnregisterAudioSessionNotification(IntPtr client);
    }

    [ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IAudioSessionControl2
    {
        int GetState(out int state);
        int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
        int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string name, ref Guid context);
        int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string path);
        int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid context);
        int GetGroupingParam(out Guid groupingId);
        int SetGroupingParam(ref Guid groupingId, ref Guid context);
        int RegisterAudioSessionNotification(IntPtr client);
        int UnregisterAudioSessionNotification(IntPtr client);
        int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string identifier);
        int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string identifier);
        int GetProcessId(out uint processId);
        int IsSystemSoundsSession();
        int SetDuckingPreference(bool optOut);
    }

    [ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ISimpleAudioVolume
    {
        int SetMasterVolume(float level, ref Guid context);
        int GetMasterVolume(out float level);
        int SetMute(bool muted, ref Guid context);
        int GetMute(out bool muted);
    }

    internal static class Protocol
    {
        private static readonly object OutputLock = new object();

        public static void Reply(int id, bool ok, object result, string error)
        {
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["id"] = id;
            payload["ok"] = ok;
            if (ok) payload["result"] = result;
            else payload["error"] = error;
            Write(payload);
        }

        public static void Event(string name, object value)
        {
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["event"] = name;
            payload["payload"] = value;
            Write(payload);
        }

        private static void Write(object value)
        {
            lock (OutputLock)
            {
                JavaScriptSerializer serializer = new JavaScriptSerializer();
                serializer.MaxJsonLength = 16 * 1024 * 1024;
                Console.Out.WriteLine(serializer.Serialize(value));
                Console.Out.Flush();
            }
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct APPBARDATA
    {
        public uint cbSize;
        public IntPtr hWnd;
        public uint uCallbackMessage;
        public uint uEdge;
        public RECT rc;
        public IntPtr lParam;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    internal struct MONITORINFO
    {
        public uint cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public uint dwFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct POINT
    {
        public int X;
        public int Y;
    }

    internal static class NativeMethods
    {
        public delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr parameter);
        public const uint ABM_NEW = 0;
        public const uint ABM_REMOVE = 1;
        public const uint ABM_QUERYPOS = 2;
        public const uint ABM_SETPOS = 3;
        public const uint ABE_LEFT = 0;
        public const uint ABE_TOP = 1;
        public const uint ABE_RIGHT = 2;
        public const uint ABE_BOTTOM = 3;
        public const uint MONITOR_DEFAULTTONEAREST = 2;
        public const uint SWP_NOACTIVATE = 0x0010;
        public const uint SWP_SHOWWINDOW = 0x0040;
        public const uint SWP_NOZORDER = 0x0004;
        public const uint WS_POPUP = 0x80000000;
        public const uint WS_EX_TRANSPARENT = 0x00000020;
        public const uint WS_EX_TOOLWINDOW = 0x00000080;
        public const uint WS_EX_NOACTIVATE = 0x08000000;
        public const uint KEYEVENTF_KEYUP = 0x0002;
        public const int SW_HIDE = 0;
        public const int SW_RESTORE = 9;
        public const int SW_MAXIMIZE = 3;
        public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);

        [DllImport("shell32.dll", CallingConvention = CallingConvention.StdCall)]
        public static extern UIntPtr SHAppBarMessage(uint dwMessage, ref APPBARDATA pData);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint flags);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint flags);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFO info);

        [DllImport("user32.dll")]
        public static extern uint GetDpiForWindow(IntPtr hwnd);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr parameter);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetForegroundWindow(IntPtr hwnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool BringWindowToTop(IntPtr hwnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool AttachThreadInput(uint attach, uint attachTo, bool value);

        [DllImport("kernel32.dll")]
        public static extern uint GetCurrentThreadId();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int maxCount);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShowWindow(IntPtr hwnd, int command);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool IsZoomed(IntPtr hwnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool IsIconic(IntPtr hwnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetWindowRect(IntPtr hwnd, out RECT rect);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetClientRect(IntPtr hwnd, out RECT rect);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ClientToScreen(IntPtr hwnd, ref POINT point);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool IsWindowVisible(IntPtr hwnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetClassName(IntPtr hwnd, StringBuilder className, int maxCount);

        [DllImport("user32.dll")]
        public static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extraInfo);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern IntPtr CreateWindowEx(uint extendedStyle, string className, string windowName, uint style,
            int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr parameter);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool DestroyWindow(IntPtr hwnd);
    }

    internal static class WindowService
    {
        internal static List<IntPtr> VisibleWindows(string processName, string className)
        {
            List<IntPtr> windows = new List<IntPtr>();
            NativeMethods.EnumWindows(delegate(IntPtr hwnd, IntPtr parameter)
            {
                if (!NativeMethods.IsWindowVisible(hwnd) || hwnd == AppBarService.TargetWindow) return true;
                uint processId;
                NativeMethods.GetWindowThreadProcessId(hwnd, out processId);
                string actualProcess = "";
                try { actualProcess = Process.GetProcessById((int)processId).ProcessName.ToLowerInvariant(); } catch { }
                if (!String.IsNullOrEmpty(processName) && actualProcess != processName.ToLowerInvariant()) return true;
                if (!String.IsNullOrEmpty(className))
                {
                    StringBuilder actualClass = new StringBuilder(128);
                    NativeMethods.GetClassName(hwnd, actualClass, actualClass.Capacity);
                    if (actualClass.ToString() != className) return true;
                }
                windows.Add(hwnd);
                return true;
            }, IntPtr.Zero);
            return windows;
        }

        public static bool ActivateChromeProfile(string profileName)
        {
            string expected = (profileName ?? "").Trim();
            if (String.IsNullOrEmpty(expected)) return false;
            foreach (IntPtr window in VisibleWindows("chrome", null))
            {
                try
                {
                    AutomationElement root = AutomationElement.FromHandle(window);
                    if (!ChromeProfileMatches(root, expected)) continue;
                    NativeMethods.ShowWindow(window, NativeMethods.SW_RESTORE);
                    NativeMethods.SetForegroundWindow(window);
                    return true;
                }
                catch { }
            }
            return false;
        }

        public static bool ActivateChromeTab(string profileName, string targetUrl)
        {
            string expectedProfile = (profileName ?? "").Trim();
            if (String.IsNullOrEmpty(expectedProfile) || String.IsNullOrEmpty(targetUrl)) return false;
            foreach (IntPtr window in VisibleWindows("chrome", null))
            {
                try
                {
                    AutomationElement root = AutomationElement.FromHandle(window);
                    if (!ChromeProfileMatches(root, expectedProfile)) continue;
                    Condition tabCondition = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem);
                    AutomationElementCollection tabs = root.FindAll(TreeScope.Descendants, tabCondition);
                    AutomationElement original = null;
                    foreach (AutomationElement tab in tabs)
                    {
                        object selectionObject;
                        if (!tab.TryGetCurrentPattern(SelectionItemPattern.Pattern, out selectionObject)) continue;
                        SelectionItemPattern selection = (SelectionItemPattern)selectionObject;
                        if (selection.Current.IsSelected) original = tab;
                        selection.Select();
                        Thread.Sleep(65);
                        string currentUrl = ReadBrowserUrl(root);
                        if (!UrlsMatch(currentUrl, targetUrl)) continue;
                        NativeMethods.ShowWindow(window, NativeMethods.SW_RESTORE);
                        NativeMethods.SetForegroundWindow(window);
                        return true;
                    }
                    if (original != null)
                    {
                        object originalSelection;
                        if (original.TryGetCurrentPattern(SelectionItemPattern.Pattern, out originalSelection))
                            ((SelectionItemPattern)originalSelection).Select();
                    }
                }
                catch { }
            }
            return false;
        }

        private static bool ChromeProfileMatches(AutomationElement root, string expected)
        {
            Condition profileButton = new PropertyCondition(AutomationElement.AutomationIdProperty, "view_1018");
            AutomationElement element = root.FindFirst(TreeScope.Descendants, profileButton);
            return element != null && String.Equals(element.Current.Name.Trim(), expected, StringComparison.CurrentCultureIgnoreCase);
        }

        private static string ReadBrowserUrl(AutomationElement root)
        {
            AutomationElement addressBar = root.FindFirst(TreeScope.Descendants,
                new PropertyCondition(AutomationElement.AutomationIdProperty, "view_1012"));
            if (addressBar != null)
            {
                object addressValue;
                if (addressBar.TryGetCurrentPattern(ValuePattern.Pattern, out addressValue))
                    return ((ValuePattern)addressValue).Current.Value;
            }
            Condition editCondition = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit);
            AutomationElementCollection edits = root.FindAll(TreeScope.Descendants, editCondition);
            foreach (AutomationElement edit in edits)
            {
                object valueObject;
                if (!edit.TryGetCurrentPattern(ValuePattern.Pattern, out valueObject)) continue;
                string value = ((ValuePattern)valueObject).Current.Value;
                if (value.Contains(".") && !value.Contains(" ")) return value;
            }
            return null;
        }

        private static bool UrlsMatch(string actual, string expected)
        {
            if (String.IsNullOrEmpty(actual) || String.IsNullOrEmpty(expected)) return false;
            Uri actualUri;
            Uri expectedUri;
            if (!actual.Contains("://")) actual = "https://" + actual;
            if (!Uri.TryCreate(actual, UriKind.Absolute, out actualUri) || !Uri.TryCreate(expected, UriKind.Absolute, out expectedUri)) return false;
            string actualHost = actualUri.Host.ToLowerInvariant();
            string expectedHost = expectedUri.Host.ToLowerInvariant();
            if (actualHost.StartsWith("www.")) actualHost = actualHost.Substring(4);
            if (expectedHost.StartsWith("www.")) expectedHost = expectedHost.Substring(4);
            string actualPath = actualUri.PathAndQuery.TrimEnd('/');
            string expectedPath = expectedUri.PathAndQuery.TrimEnd('/');
            if (actualHost != expectedHost) return false;
            if (String.IsNullOrEmpty(expectedPath)) return true;
            return actualPath == expectedPath || actualPath.StartsWith(expectedPath + "/", StringComparison.OrdinalIgnoreCase);
        }

        public static bool ExplorerOpen(string path, string mode)
        {
            string folder = Path.GetFullPath(path ?? "");
            if (!Directory.Exists(folder)) throw new DirectoryNotFoundException("Pasta não encontrada: " + folder);
            if (mode == "new-window")
            {
                return LaunchExplorerMaximized(folder, true);
            }
            if (mode == "reuse-tab" && ActivateExplorerTab(folder)) return true;
            List<IntPtr> windows = VisibleWindows("explorer", "CabinetWClass");
            if (windows.Count == 0)
            {
                return LaunchExplorerMaximized(folder, false);
            }
            return NavigateExplorer(windows[0], folder, true);
        }

        private static bool LaunchExplorerMaximized(string folder, bool forceNewWindow)
        {
            HashSet<IntPtr> previous = new HashSet<IntPtr>(VisibleWindows("explorer", "CabinetWClass"));
            ProcessStartInfo start = new ProcessStartInfo("explorer.exe", (forceNewWindow ? "/n," : "") + "\"" + folder + "\"");
            start.UseShellExecute = true;
            start.WindowStyle = ProcessWindowStyle.Maximized;
            Process.Start(start);
            for (int attempt = 0; attempt < 25; attempt++)
            {
                Thread.Sleep(80);
                List<IntPtr> windows = VisibleWindows("explorer", "CabinetWClass");
                IntPtr opened = windows.Find(window => !previous.Contains(window));
                if (opened == IntPtr.Zero && previous.Count == 0 && windows.Count > 0) opened = windows[0];
                if (opened == IntPtr.Zero) continue;
                ShowExplorerMaximized(opened);
                return true;
            }
            return false;
        }

        private static bool ActivateExplorerTab(string folder)
        {
            string folderName = new DirectoryInfo(folder).Name;
            if (String.IsNullOrEmpty(folderName)) folderName = folder.TrimEnd(Path.DirectorySeparatorChar);
            foreach (IntPtr window in VisibleWindows("explorer", "CabinetWClass"))
            {
                try
                {
                    StringBuilder title = new StringBuilder(512);
                    NativeMethods.GetWindowText(window, title, title.Capacity);
                    AutomationElement root = AutomationElement.FromHandle(window);
                    Condition tabCondition = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem);
                    AutomationElementCollection tabs = root.FindAll(TreeScope.Descendants, tabCondition);
                    foreach (AutomationElement tab in tabs)
                    {
                        string tabName = tab.Current.Name ?? "";
                        if (tabName.IndexOf(folderName, StringComparison.CurrentCultureIgnoreCase) < 0) continue;
                        object selectionObject;
                        if (tab.TryGetCurrentPattern(SelectionItemPattern.Pattern, out selectionObject))
                            ((SelectionItemPattern)selectionObject).Select();
                        ShowExplorerMaximized(window);
                        return true;
                    }
                    if (title.ToString().IndexOf(folderName, StringComparison.CurrentCultureIgnoreCase) >= 0)
                    {
                        ShowExplorerMaximized(window);
                        return true;
                    }
                }
                catch { }
            }
            return false;
        }

        private static bool NavigateExplorer(IntPtr window, string folder, bool newTab)
        {
            ShowExplorerMaximized(window);
            Thread.Sleep(100);
            try
            {
                AutomationElement root = AutomationElement.FromHandle(window);
                if (newTab)
                {
                    Condition addButtonCondition = new PropertyCondition(AutomationElement.AutomationIdProperty, "AddButton");
                    AutomationElement addButton = root.FindFirst(TreeScope.Descendants, addButtonCondition);
                    object invokeObject;
                    if (addButton == null || !addButton.TryGetCurrentPattern(InvokePattern.Pattern, out invokeObject)) return false;
                    ((InvokePattern)invokeObject).Invoke();
                    Thread.Sleep(350);
                    root = AutomationElement.FromHandle(window);
                }
                if (NavigateExplorerViaShell(window, folder))
                {
                    ShowExplorerMaximized(window);
                    return true;
                }
                Condition editCondition = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit);
                AutomationElementCollection edits = root.FindAll(TreeScope.Descendants, editCondition);
                AutomationElement addressBar = null;
                foreach (AutomationElement edit in edits)
                {
                    if (edit.Current.AutomationId != "TextBox") continue;
                    string name = (edit.Current.Name ?? "").ToLowerInvariant();
                    if (name.Contains("search") || name.Contains("pesquisar")) continue;
                    addressBar = edit;
                    break;
                }
                if (addressBar == null) return false;
                object valueObject;
                if (!addressBar.TryGetCurrentPattern(ValuePattern.Pattern, out valueObject)) return false;
                addressBar.SetFocus();
                ((ValuePattern)valueObject).SetValue(folder);
                Thread.Sleep(80);
                PressKey(0x0D);
                Thread.Sleep(120);
                ShowExplorerMaximized(window);
                return true;
            }
            catch { return false; }
        }

        private static bool NavigateExplorerViaShell(IntPtr window, string folder)
        {
            object shell = null;
            object windows = null;
            object browser = null;
            try
            {
                Type shellType = Type.GetTypeFromProgID("Shell.Application");
                if (shellType == null) return false;
                shell = Activator.CreateInstance(shellType);
                windows = shellType.InvokeMember("Windows", BindingFlags.InvokeMethod, null, shell, null);
                Type windowsType = windows.GetType();
                int count = Convert.ToInt32(windowsType.InvokeMember("Count", BindingFlags.GetProperty, null, windows, null));
                for (int index = count - 1; index >= 0; index--)
                {
                    object candidate = windowsType.InvokeMember("Item", BindingFlags.InvokeMethod, null, windows, new object[] { index });
                    if (candidate == null) continue;
                    long hwnd = Convert.ToInt64(candidate.GetType().InvokeMember("HWND", BindingFlags.GetProperty, null, candidate, null));
                    if (new IntPtr(hwnd) == window) { browser = candidate; break; }
                    if (Marshal.IsComObject(candidate)) Marshal.FinalReleaseComObject(candidate);
                }
                if (browser == null) return false;
                browser.GetType().InvokeMember("Navigate2", BindingFlags.InvokeMethod | BindingFlags.OptionalParamBinding, null, browser, new object[] { folder });
                return true;
            }
            catch { return false; }
            finally
            {
                if (browser != null && Marshal.IsComObject(browser)) Marshal.FinalReleaseComObject(browser);
                if (windows != null && Marshal.IsComObject(windows)) Marshal.FinalReleaseComObject(windows);
                if (shell != null && Marshal.IsComObject(shell)) Marshal.FinalReleaseComObject(shell);
            }
        }

        private static void ShowExplorerMaximized(IntPtr window)
        {
            if (NativeMethods.IsIconic(window)) NativeMethods.ShowWindow(window, NativeMethods.SW_RESTORE);
            NativeMethods.ShowWindow(window, NativeMethods.SW_MAXIMIZE);
            ForceForeground(window);
        }

        private static void ForceForeground(IntPtr window)
        {
            IntPtr foreground = NativeMethods.GetForegroundWindow();
            uint foregroundProcess;
            uint targetProcess;
            uint foregroundThread = NativeMethods.GetWindowThreadProcessId(foreground, out foregroundProcess);
            uint targetThread = NativeMethods.GetWindowThreadProcessId(window, out targetProcess);
            uint currentThread = NativeMethods.GetCurrentThreadId();
            if (foregroundThread != 0) NativeMethods.AttachThreadInput(currentThread, foregroundThread, true);
            if (targetThread != 0 && targetThread != foregroundThread) NativeMethods.AttachThreadInput(currentThread, targetThread, true);
            NativeMethods.BringWindowToTop(window);
            NativeMethods.SetForegroundWindow(window);
            if (targetThread != 0 && targetThread != foregroundThread) NativeMethods.AttachThreadInput(currentThread, targetThread, false);
            if (foregroundThread != 0) NativeMethods.AttachThreadInput(currentThread, foregroundThread, false);
        }

        private static void PressKey(byte key)
        {
            NativeMethods.keybd_event(key, 0, 0, UIntPtr.Zero);
            NativeMethods.keybd_event(key, 0, NativeMethods.KEYEVENTF_KEYUP, UIntPtr.Zero);
        }

        public static bool Activate(string processName, string titleHint, bool requireTitle)
        {
            string expectedProcess = (processName ?? "").Trim().ToLowerInvariant();
            string expectedTitle = (titleHint ?? "").Trim();
            IntPtr match = IntPtr.Zero;
            NativeMethods.EnumWindows(delegate(IntPtr hwnd, IntPtr parameter)
            {
                if (!NativeMethods.IsWindowVisible(hwnd) || hwnd == AppBarService.TargetWindow) return true;
                uint processId;
                NativeMethods.GetWindowThreadProcessId(hwnd, out processId);
                string actualProcess = "";
                try { actualProcess = Process.GetProcessById((int)processId).ProcessName.ToLowerInvariant(); } catch { }
                StringBuilder title = new StringBuilder(512);
                NativeMethods.GetWindowText(hwnd, title, title.Capacity);
                bool processMatches = String.IsNullOrEmpty(expectedProcess) || actualProcess == expectedProcess;
                bool titleMatches = !String.IsNullOrEmpty(expectedTitle) && title.ToString().IndexOf(expectedTitle, StringComparison.CurrentCultureIgnoreCase) >= 0;
                if (processMatches && (titleMatches || (!requireTitle && !String.IsNullOrEmpty(expectedProcess))))
                {
                    match = hwnd;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
            if (match == IntPtr.Zero) return false;
            NativeMethods.ShowWindow(match, NativeMethods.SW_RESTORE);
            NativeMethods.SetForegroundWindow(match);
            return true;
        }

        public static bool MoveForeground(int x, int y, int width, int height)
        {
            IntPtr window = IntPtr.Zero;
            for (int attempt = 0; attempt < 12; attempt++)
            {
                Thread.Sleep(250);
                window = NativeMethods.GetForegroundWindow();
                if (window != IntPtr.Zero && window != AppBarService.TargetWindow && NativeMethods.IsWindowVisible(window)) break;
            }
            if (window == IntPtr.Zero || window == AppBarService.TargetWindow || !NativeMethods.IsWindowVisible(window)) return false;
            StringBuilder className = new StringBuilder(128);
            NativeMethods.GetClassName(window, className, className.Capacity);
            string kind = className.ToString();
            if (kind == "Progman" || kind == "WorkerW" || kind == "Shell_TrayWnd") return false;
            bool maximized = NativeMethods.IsZoomed(window);
            if (maximized) NativeMethods.ShowWindow(window, NativeMethods.SW_RESTORE);
            bool moved = NativeMethods.SetWindowPos(window, IntPtr.Zero, x, y, Math.Max(200, width), Math.Max(160, height),
                NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_NOZORDER);
            if (maximized) NativeMethods.ShowWindow(window, NativeMethods.SW_MAXIMIZE);
            return moved;
        }
    }

    internal static class AppBarService
    {
        private static readonly object Sync = new object();
        private static IntPtr ElectronWindow = IntPtr.Zero;
        private static IntPtr HostWindow = IntPtr.Zero;
        private static uint Edge = NativeMethods.ABE_RIGHT;
        private static uint CallbackMessage = 0x8001;
        private static int WidthDip = 72;
        private static bool Registered;
        private static IntPtr MonitorHandle = IntPtr.Zero;

        public static IntPtr TargetWindow { get { lock (Sync) { return ElectronWindow; } } }
        public static IntPtr TargetMonitor { get { lock (Sync) { return MonitorHandle; } } }

        public static object Register(ulong hwndValue, string edge, int widthDip, uint callbackMessage)
        {
            lock (Sync)
            {
                IntPtr newHandle = new IntPtr(unchecked((long)hwndValue));
                uint newEdge = ParseEdge(edge);
                if (Registered && (newHandle != ElectronWindow || newEdge != Edge)) RemoveInternal(false);
                ElectronWindow = newHandle;
                EnsureHostWindow();
                MonitorHandle = NativeMethods.MonitorFromWindow(ElectronWindow, NativeMethods.MONITOR_DEFAULTTONEAREST);
                Edge = newEdge;
                WidthDip = Math.Max(48, Math.Min(640, widthDip));
                CallbackMessage = callbackMessage;
                if (!Registered)
                {
                    APPBARDATA data = NewData();
                    data.uCallbackMessage = CallbackMessage;
                    UIntPtr result = NativeMethods.SHAppBarMessage(NativeMethods.ABM_NEW, ref data);
                    if (result == UIntPtr.Zero) throw new InvalidOperationException("O Windows recusou o registro da AppBar.");
                    Registered = true;
                }
                return QueryAndSet();
            }
        }

        public static object Resize(string edge, int widthDip)
        {
            lock (Sync)
            {
                uint nextEdge = ParseEdge(edge);
                if (Registered) RemoveInternal(false);
                Edge = nextEdge;
                WidthDip = Math.Max(48, Math.Min(640, widthDip));
                if (HostWindow != IntPtr.Zero && ElectronWindow != IntPtr.Zero)
                {
                    APPBARDATA registration = NewData();
                    registration.uCallbackMessage = CallbackMessage;
                    if (NativeMethods.SHAppBarMessage(NativeMethods.ABM_NEW, ref registration) == UIntPtr.Zero)
                        throw new InvalidOperationException("Não foi possível redimensionar a AppBar.");
                    Registered = true;
                }
                if (!Registered) return null;
                return QueryAndSet();
            }
        }

        public static object Refresh()
        {
            lock (Sync)
            {
                if (!Registered) return null;
                return QueryAndSet();
            }
        }

        public static void Remove()
        {
            lock (Sync) { RemoveInternal(false); }
        }

        public static void Shutdown()
        {
            lock (Sync) { RemoveInternal(true); }
        }

        private static void RemoveInternal(bool clearHandle)
        {
            if (Registered && HostWindow != IntPtr.Zero)
            {
                APPBARDATA data = NewData();
                NativeMethods.SHAppBarMessage(NativeMethods.ABM_REMOVE, ref data);
            }
            Registered = false;
            if (clearHandle)
            {
                if (HostWindow != IntPtr.Zero) NativeMethods.DestroyWindow(HostWindow);
                HostWindow = IntPtr.Zero;
                ElectronWindow = IntPtr.Zero;
                MonitorHandle = IntPtr.Zero;
            }
        }

        private static Dictionary<string, object> QueryAndSet()
        {
            IntPtr monitor = MonitorHandle;
            if (monitor == IntPtr.Zero)
            {
                monitor = NativeMethods.MonitorFromWindow(ElectronWindow, NativeMethods.MONITOR_DEFAULTTONEAREST);
                MonitorHandle = monitor;
            }
            MONITORINFO info = new MONITORINFO();
            info.cbSize = (uint)Marshal.SizeOf(typeof(MONITORINFO));
            if (!NativeMethods.GetMonitorInfo(monitor, ref info)) throw new InvalidOperationException("Não foi possível consultar o monitor selecionado.");
            uint dpi = 96;
            try { dpi = NativeMethods.GetDpiForWindow(ElectronWindow); } catch (EntryPointNotFoundException) { }
            if (dpi == 0) dpi = 96;
            int thicknessPixels = Math.Max(1, (int)Math.Round(WidthDip * dpi / 96.0));
            APPBARDATA data = NewData();
            data.uEdge = Edge;
            data.rc = info.rcMonitor;
            SetThickness(ref data.rc, thicknessPixels);
            NativeMethods.SHAppBarMessage(NativeMethods.ABM_QUERYPOS, ref data);
            SetThickness(ref data.rc, thicknessPixels);
            NativeMethods.SHAppBarMessage(NativeMethods.ABM_SETPOS, ref data);
            NativeMethods.SetWindowPos(HostWindow, IntPtr.Zero, data.rc.Left, data.rc.Top,
                data.rc.Right - data.rc.Left, data.rc.Bottom - data.rc.Top,
                NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_NOZORDER);
            NativeMethods.SetWindowPos(ElectronWindow, NativeMethods.HWND_TOPMOST, data.rc.Left, data.rc.Top,
                data.rc.Right - data.rc.Left, data.rc.Bottom - data.rc.Top,
                NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["left"] = data.rc.Left;
            result["top"] = data.rc.Top;
            result["right"] = data.rc.Right;
            result["bottom"] = data.rc.Bottom;
            result["dpi"] = dpi;
            return result;
        }

        private static uint ParseEdge(string edge)
        {
            if (edge == "left") return NativeMethods.ABE_LEFT;
            if (edge == "top") return NativeMethods.ABE_TOP;
            if (edge == "bottom") return NativeMethods.ABE_BOTTOM;
            return NativeMethods.ABE_RIGHT;
        }

        private static void SetThickness(ref RECT rect, int pixels)
        {
            if (Edge == NativeMethods.ABE_LEFT) rect.Right = rect.Left + pixels;
            else if (Edge == NativeMethods.ABE_RIGHT) rect.Left = rect.Right - pixels;
            else if (Edge == NativeMethods.ABE_TOP) rect.Bottom = rect.Top + pixels;
            else rect.Top = rect.Bottom - pixels;
        }

        private static APPBARDATA NewData()
        {
            APPBARDATA data = new APPBARDATA();
            data.cbSize = (uint)Marshal.SizeOf(typeof(APPBARDATA));
            data.hWnd = HostWindow;
            return data;
        }

        private static void EnsureHostWindow()
        {
            if (HostWindow != IntPtr.Zero) return;
            HostWindow = NativeMethods.CreateWindowEx(
                NativeMethods.WS_EX_TOOLWINDOW | NativeMethods.WS_EX_NOACTIVATE | NativeMethods.WS_EX_TRANSPARENT,
                "STATIC", "MUSB AppBar Host", NativeMethods.WS_POPUP,
                0, 0, 0, 0, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            if (HostWindow == IntPtr.Zero) throw new InvalidOperationException("Não foi possível criar a janela nativa da AppBar.");
        }
    }

    internal static class FullscreenWatcher
    {
        private static Timer Timer;
        private static bool LastValue;

        public static void Start()
        {
            if (Timer == null) Timer = new Timer(Check, null, 700, 700);
        }

        public static void Stop()
        {
            if (Timer != null) Timer.Dispose();
            Timer = null;
        }

        private static void Check(object state)
        {
            bool current = IsFullscreenOnTargetMonitor();
            if (current == LastValue) return;
            LastValue = current;
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["fullscreen"] = current;
            Protocol.Event("fullscreen.changed", payload);
        }

        private static bool IsFullscreenOnTargetMonitor()
        {
            IntPtr target = AppBarService.TargetWindow;
            IntPtr foreground = NativeMethods.GetForegroundWindow();
            if (target == IntPtr.Zero || foreground == IntPtr.Zero || foreground == target || !NativeMethods.IsWindowVisible(foreground)) return false;
            StringBuilder className = new StringBuilder(128);
            NativeMethods.GetClassName(foreground, className, className.Capacity);
            string kind = className.ToString();
            if (kind == "Progman" || kind == "WorkerW" || kind == "Shell_TrayWnd" || kind == "Windows.UI.Core.CoreWindow") return false;
            IntPtr foregroundMonitor = NativeMethods.MonitorFromWindow(foreground, NativeMethods.MONITOR_DEFAULTTONEAREST);
            IntPtr targetMonitor = AppBarService.TargetMonitor;
            if (foregroundMonitor != targetMonitor) return false;
            MONITORINFO info = new MONITORINFO();
            info.cbSize = (uint)Marshal.SizeOf(typeof(MONITORINFO));
            RECT client;
            if (!NativeMethods.GetMonitorInfo(foregroundMonitor, ref info) || !NativeMethods.GetClientRect(foreground, out client)) return false;
            POINT topLeft = new POINT();
            topLeft.X = client.Left;
            topLeft.Y = client.Top;
            POINT bottomRight = new POINT();
            bottomRight.X = client.Right;
            bottomRight.Y = client.Bottom;
            if (!NativeMethods.ClientToScreen(foreground, ref topLeft) || !NativeMethods.ClientToScreen(foreground, ref bottomRight)) return false;
            const int tolerance = 3;
            return topLeft.X <= info.rcMonitor.Left + tolerance && topLeft.Y <= info.rcMonitor.Top + tolerance &&
                   bottomRight.X >= info.rcMonitor.Right - tolerance && bottomRight.Y >= info.rcMonitor.Bottom - tolerance;
        }
    }

    internal static class AudioService
    {
        private static readonly object Sync = new object();
        private static readonly Guid ManagerId = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
        private static readonly Guid EventContext = new Guid("B4C15D3A-EB1A-48C4-944A-FF688EAB54C7");
        private static readonly Dictionary<string, ISimpleAudioVolume> Volumes = new Dictionary<string, ISimpleAudioVolume>();
        private static readonly Dictionary<string, string> IconCache = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        // Opening a process and reading its file details is slow, so it is done once per app, not on every poll.
        private static Dictionary<uint, AppInfo> Apps = new Dictionary<uint, AppInfo>();

        private sealed class AppInfo
        {
            public string ProcessName = "Aplicativo";
            public string Executable;
            public string Description;
            public int Reads;
        }
        private static Timer Timer;
        private static string LastPayload = "";
        private static bool Polling;

        public static bool Start()
        {
            lock (Sync)
            {
                if (Timer != null) return true;
                Timer = new Timer(Poll, null, 80, 1000);
                return true;
            }
        }

        public static void Stop()
        {
            lock (Sync)
            {
                if (Timer != null) Timer.Dispose();
                Timer = null;
                ReleaseVolumes();
            }
        }

        public static bool SetVolume(string sessionId, int volume)
        {
            lock (Sync)
            {
                ISimpleAudioVolume control;
                if (!Volumes.TryGetValue(sessionId, out control)) return false;
                try
                {
                    Guid context = EventContext;
                    return control.SetMasterVolume(Math.Max(0, Math.Min(100, volume)) / 100f, ref context) >= 0;
                }
                catch { return false; }
            }
        }

        public static bool SetMuted(string sessionId, bool muted)
        {
            lock (Sync)
            {
                ISimpleAudioVolume control;
                if (!Volumes.TryGetValue(sessionId, out control)) return false;
                try
                {
                    Guid context = EventContext;
                    return control.SetMute(muted, ref context) >= 0;
                }
                catch { return false; }
            }
        }

        private static void Poll(object state)
        {
            lock (Sync)
            {
                if (Polling) return;
                Polling = true;
            }
            IMMDeviceEnumerator deviceEnumerator = null;
            IMMDevice device = null;
            IAudioSessionManager2 manager = null;
            IAudioSessionEnumerator sessions = null;
            try
            {
                deviceEnumerator = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
                Marshal.ThrowExceptionForHR(deviceEnumerator.GetDefaultAudioEndpoint(EDataFlow.Render, ERole.Multimedia, out device));
                object managerObject;
                Guid managerId = ManagerId;
                Marshal.ThrowExceptionForHR(device.Activate(ref managerId, 23, IntPtr.Zero, out managerObject));
                manager = (IAudioSessionManager2)managerObject;
                Marshal.ThrowExceptionForHR(manager.GetSessionEnumerator(out sessions));
                int count;
                Marshal.ThrowExceptionForHR(sessions.GetCount(out count));
                List<object> items = new List<object>();
                Dictionary<string, ISimpleAudioVolume> nextVolumes = new Dictionary<string, ISimpleAudioVolume>();
                Dictionary<uint, AppInfo> nextApps = new Dictionary<uint, AppInfo>();
                for (int index = 0; index < count; index++)
                {
                    IAudioSessionControl baseControl = null;
                    try
                    {
                        if (sessions.GetSession(index, out baseControl) < 0 || baseControl == null) continue;
                        IAudioSessionControl2 control = baseControl as IAudioSessionControl2;
                        ISimpleAudioVolume volumeControl = baseControl as ISimpleAudioVolume;
                        if (control == null || volumeControl == null) continue;
                        int sessionState;
                        uint processId;
                        if (control.GetState(out sessionState) < 0 || sessionState == 2 || control.GetProcessId(out processId) < 0 || processId == 0) continue;
                        string sessionId;
                        if (control.GetSessionInstanceIdentifier(out sessionId) < 0 || String.IsNullOrWhiteSpace(sessionId)) sessionId = processId.ToString() + "::" + index.ToString();
                        float level;
                        bool muted;
                        if (volumeControl.GetMasterVolume(out level) < 0 || volumeControl.GetMute(out muted) < 0) continue;
                        string displayName;
                        control.GetDisplayName(out displayName);
                        AppInfo app;
                        if (!nextApps.TryGetValue(processId, out app))
                        {
                            app = ReadApp(processId);
                            nextApps[processId] = app;
                        }
                        if (String.IsNullOrWhiteSpace(displayName)) displayName = String.IsNullOrWhiteSpace(app.Description) ? FriendlyName(app.ProcessName) : app.Description;
                        Dictionary<string, object> item = new Dictionary<string, object>();
                        item["id"] = sessionId;
                        item["name"] = displayName;
                        item["processName"] = app.ProcessName;
                        item["processId"] = processId;
                        item["volume"] = (int)Math.Round(Math.Max(0, Math.Min(1, level)) * 100);
                        item["muted"] = muted;
                        item["iconDataUrl"] = IconDataUrl(app.Executable);
                        items.Add(item);
                        nextVolumes[sessionId] = volumeControl;
                        baseControl = null; // Retained through nextVolumes.
                    }
                    catch { }
                    finally { if (baseControl != null && Marshal.IsComObject(baseControl)) Marshal.ReleaseComObject(baseControl); }
                }
                items.Sort(delegate(object left, object right)
                {
                    Dictionary<string, object> a = (Dictionary<string, object>)left;
                    Dictionary<string, object> b = (Dictionary<string, object>)right;
                    return StringComparer.CurrentCultureIgnoreCase.Compare(Convert.ToString(a["name"]), Convert.ToString(b["name"]));
                });
                lock (Sync)
                {
                    ReleaseVolumes();
                    foreach (KeyValuePair<string, ISimpleAudioVolume> pair in nextVolumes) Volumes[pair.Key] = pair.Value;
                    // Apps without a session are forgotten, so a reused process id is read again.
                    Apps = nextApps;
                }
                Dictionary<string, object> payload = new Dictionary<string, object>();
                payload["available"] = true;
                payload["sessions"] = items;
                Publish(payload);
            }
            catch (Exception ex)
            {
                Dictionary<string, object> payload = new Dictionary<string, object>();
                payload["available"] = false;
                payload["sessions"] = new object[0];
                payload["error"] = ex.GetBaseException().Message;
                Publish(payload);
            }
            finally
            {
                if (sessions != null && Marshal.IsComObject(sessions)) Marshal.ReleaseComObject(sessions);
                if (manager != null && Marshal.IsComObject(manager)) Marshal.ReleaseComObject(manager);
                if (device != null && Marshal.IsComObject(device)) Marshal.ReleaseComObject(device);
                if (deviceEnumerator != null && Marshal.IsComObject(deviceEnumerator)) Marshal.ReleaseComObject(deviceEnumerator);
                lock (Sync) { Polling = false; }
            }
        }

        private static AppInfo ReadApp(uint processId)
        {
            AppInfo app;
            lock (Sync) { Apps.TryGetValue(processId, out app); }
            // An app that is still starting can refuse the first reads.
            if (app != null && (app.Executable != null || app.Reads >= 5)) return app;
            if (app == null) app = new AppInfo();
            app.Reads++;
            try
            {
                using (Process process = Process.GetProcessById((int)processId))
                {
                    app.ProcessName = process.ProcessName;
                    app.Executable = process.MainModule.FileName;
                    app.Description = FileVersionInfo.GetVersionInfo(app.Executable).FileDescription;
                }
            }
            catch { }
            return app;
        }

        private static void Publish(Dictionary<string, object> payload)
        {
            JavaScriptSerializer serializer = new JavaScriptSerializer();
            string serialized = serializer.Serialize(payload);
            if (serialized == LastPayload) return;
            LastPayload = serialized;
            Protocol.Event("audio.snapshot", payload);
        }

        private static string FriendlyName(string processName)
        {
            if (String.IsNullOrWhiteSpace(processName)) return "Aplicativo";
            if (String.Equals(processName, "chrome", StringComparison.OrdinalIgnoreCase)) return "Google Chrome";
            if (String.Equals(processName, "spotify", StringComparison.OrdinalIgnoreCase)) return "Spotify";
            return Char.ToUpperInvariant(processName[0]) + processName.Substring(1);
        }

        private static string IconDataUrl(string executable)
        {
            if (String.IsNullOrWhiteSpace(executable)) return null;
            string cached;
            lock (IconCache) { if (IconCache.TryGetValue(executable, out cached)) return cached; }
            string result = null;
            try
            {
                using (Icon icon = Icon.ExtractAssociatedIcon(executable))
                using (Bitmap bitmap = icon.ToBitmap())
                using (MemoryStream stream = new MemoryStream())
                {
                    bitmap.Save(stream, ImageFormat.Png);
                    result = "data:image/png;base64," + Convert.ToBase64String(stream.ToArray());
                }
            }
            catch { }
            lock (IconCache) { IconCache[executable] = result; }
            return result;
        }

        private static void ReleaseVolumes()
        {
            foreach (ISimpleAudioVolume volume in Volumes.Values)
                try { if (Marshal.IsComObject(volume)) Marshal.ReleaseComObject(volume); } catch { }
            Volumes.Clear();
        }
    }

    internal static class MediaService
    {
        private static readonly object Sync = new object();
        private static GlobalSystemMediaTransportControlsSessionManager Manager;
        private static readonly Dictionary<string, GlobalSystemMediaTransportControlsSession> Sessions = new Dictionary<string, GlobalSystemMediaTransportControlsSession>();
        private static Timer Timer;
        private static string LastPayload = "";
        private static bool Polling;
        private static string ArtworkTrack;
        private static string Artwork;
        private static int ArtworkReads;

        public static bool Start()
        {
            lock (Sync)
            {
                if (Manager != null) return true;
                try
                {
                    Manager = GlobalSystemMediaTransportControlsSessionManager.RequestAsync().AsTask().GetAwaiter().GetResult();
                    Timer = new Timer(Poll, null, 50, 1000);
                    return true;
                }
                catch (Exception ex)
                {
                    SendUnavailable(ex.Message);
                    return false;
                }
            }
        }

        public static void Stop()
        {
            lock (Sync)
            {
                if (Timer != null) Timer.Dispose();
                Timer = null;
                Sessions.Clear();
                Manager = null;
            }
        }

        public static bool Control(string sessionId, string command)
        {
            GlobalSystemMediaTransportControlsSession session;
            lock (Sync) { Sessions.TryGetValue(sessionId, out session); }
            if (session == null) return SendMediaKey(command);
            try
            {
                if (command == "previous") return session.TrySkipPreviousAsync().AsTask().GetAwaiter().GetResult();
                if (command == "next") return session.TrySkipNextAsync().AsTask().GetAwaiter().GetResult();
                return session.TryTogglePlayPauseAsync().AsTask().GetAwaiter().GetResult();
            }
            catch { return SendMediaKey(command); }
        }

        public static bool Seek(string sessionId, double seconds)
        {
            GlobalSystemMediaTransportControlsSession session;
            lock (Sync) { Sessions.TryGetValue(sessionId, out session); }
            if (session == null) return false;
            try { return session.TryChangePlaybackPositionAsync(TimeSpan.FromSeconds(Math.Max(0, seconds)).Ticks).AsTask().GetAwaiter().GetResult(); }
            catch { return false; }
        }

        public static bool SendMediaKey(string command)
        {
            byte key = command == "previous" ? (byte)0xB1 : command == "next" ? (byte)0xB0 : (byte)0xB3;
            NativeMethods.keybd_event(key, 0, 0, UIntPtr.Zero);
            NativeMethods.keybd_event(key, 0, NativeMethods.KEYEVENTF_KEYUP, UIntPtr.Zero);
            return true;
        }

        private static void Poll(object state)
        {
            lock (Sync)
            {
                if (Polling || Manager == null) return;
                Polling = true;
            }
            try
            {
                List<object> items = new List<object>();
                Dictionary<string, GlobalSystemMediaTransportControlsSession> nextSessions = new Dictionary<string, GlobalSystemMediaTransportControlsSession>();
                GlobalSystemMediaTransportControlsSession current = Manager.GetCurrentSession();
                string currentSource = current == null ? null : current.SourceAppUserModelId;
                string currentId = null;
                System.Collections.Generic.IReadOnlyList<GlobalSystemMediaTransportControlsSession> sessions = Manager.GetSessions();
                for (int index = 0; index < sessions.Count; index++)
                {
                    GlobalSystemMediaTransportControlsSession session = sessions[index];
                    string source = session.SourceAppUserModelId ?? "unknown";
                    string id = source + "::" + index.ToString();
                    nextSessions[id] = session;
                    if (currentId == null && source == currentSource) currentId = id;
                    items.Add(ToSnapshot(id, source, session));
                }
                lock (Sync)
                {
                    Sessions.Clear();
                    foreach (KeyValuePair<string, GlobalSystemMediaTransportControlsSession> entry in nextSessions) Sessions[entry.Key] = entry.Value;
                }
                Dictionary<string, object> payload = new Dictionary<string, object>();
                payload["available"] = true;
                payload["currentSessionId"] = currentId;
                payload["sessions"] = items;
                JavaScriptSerializer serializer = new JavaScriptSerializer();
                serializer.MaxJsonLength = 16 * 1024 * 1024;
                string serialized = serializer.Serialize(payload);
                if (serialized != LastPayload)
                {
                    LastPayload = serialized;
                    Protocol.Event("media.snapshot", payload);
                }
            }
            catch (Exception ex) { SendUnavailable(ex.Message); }
            finally { lock (Sync) { Polling = false; } }
        }

        private static Dictionary<string, object> ToSnapshot(string id, string source, GlobalSystemMediaTransportControlsSession session)
        {
            GlobalSystemMediaTransportControlsSessionMediaProperties properties = session.TryGetMediaPropertiesAsync().AsTask().GetAwaiter().GetResult();
            GlobalSystemMediaTransportControlsSessionPlaybackInfo playback = session.GetPlaybackInfo();
            GlobalSystemMediaTransportControlsSessionTimelineProperties timeline = session.GetTimelineProperties();
            GlobalSystemMediaTransportControlsSessionPlaybackControls controls = playback.Controls;
            Dictionary<string, object> capabilities = new Dictionary<string, object>();
            capabilities["previous"] = controls.IsPreviousEnabled;
            capabilities["toggle"] = controls.IsPlayPauseToggleEnabled || controls.IsPlayEnabled || controls.IsPauseEnabled;
            capabilities["next"] = controls.IsNextEnabled;
            capabilities["seek"] = controls.IsPlaybackPositionEnabled;
            Dictionary<string, object> result = new Dictionary<string, object>();
            result["id"] = id;
            result["source"] = source;
            result["title"] = properties == null ? "" : properties.Title ?? "";
            result["artist"] = properties == null ? "" : properties.Artist ?? "";
            result["albumTitle"] = properties == null ? "" : properties.AlbumTitle ?? "";
            result["artworkDataUrl"] = properties == null ? null : ArtworkFor(source, properties);
            result["playbackStatus"] = PlaybackStatus(playback.PlaybackStatus);
            result["positionSeconds"] = Math.Max(0, timeline.Position.TotalSeconds);
            result["durationSeconds"] = Math.Max(0, (timeline.EndTime - timeline.StartTime).TotalSeconds);
            // When the player published this position. 0 when it did not say, or when it is not playing:
            // Spotify keeps refreshing this time while paused, which would resend the same data.
            bool advancing = playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            result["lastUpdatedAt"] = !advancing || timeline.LastUpdatedTime.Year < 2000 ? 0L : timeline.LastUpdatedTime.ToUnixTimeMilliseconds();
            result["capabilities"] = capabilities;
            return result;
        }

        private static string PlaybackStatus(GlobalSystemMediaTransportControlsSessionPlaybackStatus status)
        {
            if (status == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing) return "playing";
            if (status == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Paused) return "paused";
            if (status == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Stopped || status == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Closed) return "stopped";
            return "unknown";
        }

        private static string ArtworkFor(string source, GlobalSystemMediaTransportControlsSessionMediaProperties properties)
        {
            // MUSB only shows Spotify, so other players do not need a cover.
            if (source.IndexOf("spotify", StringComparison.OrdinalIgnoreCase) < 0) return null;
            string track = source + "\n" + properties.Title + "\n" + properties.Artist + "\n" + properties.AlbumTitle;
            if (track != ArtworkTrack)
            {
                ArtworkTrack = track;
                Artwork = null;
                ArtworkReads = 0;
            }
            // The right cover can arrive a little after the title, so the first seconds are read again.
            if (ArtworkReads < (Artwork == null ? 30 : 5))
            {
                ArtworkReads++;
                Artwork = ReadArtwork(properties.Thumbnail) ?? Artwork;
            }
            return Artwork;
        }

        private static string ReadArtwork(IRandomAccessStreamReference reference)
        {
            if (reference == null) return null;
            try
            {
                IRandomAccessStreamWithContentType stream = reference.OpenReadAsync().AsTask().GetAwaiter().GetResult();
                using (stream)
                {
                    uint length = (uint)Math.Min(stream.Size, 3 * 1024 * 1024);
                    if (length == 0) return null;
                    DataReader reader = new DataReader(stream.GetInputStreamAt(0));
                    using (reader)
                    {
                        reader.LoadAsync(length).AsTask().GetAwaiter().GetResult();
                        byte[] bytes = new byte[length];
                        reader.ReadBytes(bytes);
                        string mime = stream.ContentType;
                        if (String.IsNullOrWhiteSpace(mime)) mime = bytes.Length > 3 && bytes[0] == 0x89 && bytes[1] == 0x50 ? "image/png" : "image/jpeg";
                        return "data:" + mime + ";base64," + Convert.ToBase64String(bytes);
                    }
                }
            }
            catch { return null; }
        }

        private static void SendUnavailable(string error)
        {
            Dictionary<string, object> payload = new Dictionary<string, object>();
            payload["available"] = false;
            payload["currentSessionId"] = null;
            payload["sessions"] = new object[0];
            payload["error"] = error;
            Protocol.Event("media.snapshot", payload);
        }
    }

    internal static class Program
    {
        private static Dictionary<string, object> Parameters(Dictionary<string, object> request)
        {
            object value;
            if (request.TryGetValue("params", out value)) return value as Dictionary<string, object> ?? new Dictionary<string, object>();
            return new Dictionary<string, object>();
        }

        private static string Text(Dictionary<string, object> values, string key, string fallback)
        {
            object value;
            return values.TryGetValue(key, out value) && value != null ? Convert.ToString(value) : fallback;
        }

        private static int Integer(Dictionary<string, object> values, string key, int fallback)
        {
            object value;
            return values.TryGetValue(key, out value) && value != null ? Convert.ToInt32(value) : fallback;
        }

        private static bool Boolean(Dictionary<string, object> values, string key, bool fallback)
        {
            object value;
            return values.TryGetValue(key, out value) && value != null ? Convert.ToBoolean(value) : fallback;
        }

        public static void Main()
        {
            Console.InputEncoding = Encoding.UTF8;
            Console.OutputEncoding = new UTF8Encoding(false);
            FullscreenWatcher.Start();
            JavaScriptSerializer serializer = new JavaScriptSerializer();
            serializer.MaxJsonLength = 16 * 1024 * 1024;
            bool running = true;
            while (running)
            {
                string line = Console.ReadLine();
                if (line == null) break;
                int id = 0;
                try
                {
                    Dictionary<string, object> request = serializer.Deserialize<Dictionary<string, object>>(line);
                    id = Convert.ToInt32(request["id"]);
                    string method = Convert.ToString(request["method"]);
                    Dictionary<string, object> values = Parameters(request);
                    object result = null;
                    if (method == "ping") result = "pong";
                    else if (method == "media.start") result = MediaService.Start();
                    else if (method == "media.control") result = MediaService.Control(Text(values, "sessionId", ""), Text(values, "command", "toggle"));
                    else if (method == "media.seek") result = MediaService.Seek(Text(values, "sessionId", ""), Convert.ToDouble(values["positionSeconds"]));
                    else if (method == "media.key") result = MediaService.SendMediaKey(Text(values, "command", "toggle"));
                    else if (method == "audio.start") result = AudioService.Start();
                    else if (method == "audio.setVolume") result = AudioService.SetVolume(Text(values, "sessionId", ""), Integer(values, "volume", 100));
                    else if (method == "audio.setMuted") result = AudioService.SetMuted(Text(values, "sessionId", ""), Boolean(values, "muted", false));
                    else if (method == "bluetooth.connected") result = BluetoothService.ConnectedDevices();
                    else if (method == "appbar.register")
                    {
                        ulong hwnd = UInt64.Parse(Text(values, "hwnd", "0"));
                        result = AppBarService.Register(hwnd, Text(values, "edge", "right"), Integer(values, "widthDip", 72), Convert.ToUInt32(values["callbackMessage"]));
                    }
                    else if (method == "appbar.resize") result = AppBarService.Resize(Text(values, "edge", "right"), Integer(values, "widthDip", 72));
                    else if (method == "appbar.refresh") result = AppBarService.Refresh();
                    else if (method == "appbar.remove") AppBarService.Remove();
                    else if (method == "window.moveForeground") result = WindowService.MoveForeground(
                        Integer(values, "x", 0), Integer(values, "y", 0), Integer(values, "width", 1280), Integer(values, "height", 720));
                    else if (method == "window.activate") result = WindowService.Activate(
                        Text(values, "processName", ""), Text(values, "titleHint", ""), Boolean(values, "requireTitle", false));
                    else if (method == "browser.activateProfile") result = WindowService.ActivateChromeProfile(
                        Text(values, "profileName", ""));
                    else if (method == "browser.activateTab") result = WindowService.ActivateChromeTab(
                        Text(values, "profileName", ""), Text(values, "url", ""));
                    else if (method == "explorer.open") result = WindowService.ExplorerOpen(
                        Text(values, "path", ""), Text(values, "mode", "reuse-tab"));
                    else if (method == "shutdown")
                    {
                        AppBarService.Shutdown();
                        MediaService.Stop();
                        AudioService.Stop();
                        FullscreenWatcher.Stop();
                        running = false;
                    }
                    else throw new InvalidOperationException("Método desconhecido: " + method);
                    Protocol.Reply(id, true, result, null);
                }
                catch (Exception ex)
                {
                    Protocol.Reply(id, false, null, ex.GetBaseException().Message);
                }
            }
            AppBarService.Shutdown();
            MediaService.Stop();
            AudioService.Stop();
            FullscreenWatcher.Stop();
        }
    }
}
