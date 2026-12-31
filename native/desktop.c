// Windows desktop glue for Backdrop, as a Node-API addon.
// Puts a window between the desktop picture and the icons, and reports when an app covers the screen.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>
#include <tlhelp32.h>
#include <node_api.h>

// Node-API functions live in the host .exe (Backdrop.exe), so look them up there instead of linking node.exe.
#define API(X) X(napi_get_cb_info) X(napi_get_value_int64) X(napi_get_value_int32) X(napi_create_int64) \
  X(napi_create_string_utf8) X(napi_create_function) X(napi_set_named_property) X(napi_get_boolean) X(napi_get_null) \
  X(napi_create_array) X(napi_set_element) X(napi_create_string_utf16)
#define DECL(n) static __typeof__(&n) p_##n;
API(DECL)

typedef struct { HWND parent, icons, picture; } Layer;

static Layer find_layer(int ask) {
  Layer l = {0};
  HWND progman = FindWindowW(L"Progman", NULL);
  if (!progman) return l;
  DWORD_PTR res;
  // Undocumented but long-standing: asks Explorer to create the layer behind the icons.
  if (ask) SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, &res);
  HWND icons = FindWindowExW(progman, NULL, L"SHELLDLL_DefView", NULL);
  if (icons && (GetWindowLongPtrW(progman, GWL_EXSTYLE) & 0x00200000)) { // WS_EX_NOREDIRECTIONBITMAP
    // Windows 11 24H2 and later: icons and picture both live inside Progman
    l.parent = progman; l.icons = icons; l.picture = FindWindowExW(progman, NULL, L"WorkerW", NULL);
    return l;
  }
  // Windows 10 and earlier 11: the WorkerW right after the one holding the icons
  for (HWND h = NULL; (h = FindWindowExW(NULL, h, L"WorkerW", NULL));)
    if (FindWindowExW(h, NULL, L"SHELLDLL_DefView", NULL)) {
      l.parent = FindWindowExW(NULL, h, L"WorkerW", NULL);
      if (l.parent) return l;
    }
  l.parent = FindWindowExW(progman, NULL, L"WorkerW", NULL);
  return l;
}

static void place(HWND h, HWND parent, const int32_t *r) {
  POINT p = { r[0], r[1] };
  MapWindowPoints(NULL, parent, &p, 1);
  SetWindowPos(h, NULL, p.x, p.y, r[2], r[3], SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
}

static void args(napi_env env, napi_callback_info info, int handles, int64_t *h, int32_t *r) {
  size_t n = 6; napi_value a[6];
  p_napi_get_cb_info(env, info, &n, a, NULL, NULL);
  for (int i = 0; i < handles; i++) p_napi_get_value_int64(env, a[i], &h[i]);
  for (int i = 0; r && i < 4; i++) p_napi_get_value_int32(env, a[handles + i], &r[i]);
}

// attach(hwnd, x, y, w, h) -> parent handle, or 0
static napi_value Attach(napi_env env, napi_callback_info info) {
  int64_t hv[1] = {0}; int32_t r[4] = {0}; args(env, info, 1, hv, r);
  HWND h = (HWND)(intptr_t)hv[0];
  Layer l = find_layer(1);
  if (l.parent) {
    if (!l.icons && !IsWindowVisible(l.parent)) ShowWindow(l.parent, SW_SHOWNA);
    if (l.icons) {
      SetWindowLongPtrW(h, GWL_STYLE, (GetWindowLongPtrW(h, GWL_STYLE) & ~(LONG_PTR)WS_POPUP) | WS_CHILD);
      SetWindowLongPtrW(h, GWL_EXSTYLE, GetWindowLongPtrW(h, GWL_EXSTYLE) | WS_EX_LAYERED);
      SetLayeredWindowAttributes(h, 0, 255, LWA_ALPHA);
    }
    SetParent(h, l.parent);
    if (!l.icons) SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
    if (l.icons) {
      SetWindowPos(h, l.icons, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
      if (l.picture) SetWindowPos(l.picture, h, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
    }
    place(h, l.parent, r);
    if (GetAncestor(h, GA_PARENT) != l.parent) l.parent = NULL;
  }
  napi_value out; p_napi_create_int64(env, (int64_t)(intptr_t)l.parent, &out); return out;
}
// place(hwnd, parent, x, y, w, h)
static napi_value Place(napi_env env, napi_callback_info info) {
  int64_t hv[2] = {0}; int32_t r[4] = {0}; args(env, info, 2, hv, r);
  place((HWND)(intptr_t)hv[0], (HWND)(intptr_t)hv[1], r);
  return NULL;
}
static napi_value Alive(napi_env env, napi_callback_info info) {
  int64_t hv[1] = {0}; args(env, info, 1, hv, NULL);
  napi_value out; p_napi_get_boolean(env, !!IsWindow((HWND)(intptr_t)hv[0]), &out); return out;
}
// health(hwnd) -> 0 if it can still be seen on the desktop, else why not:
// 1 it's no longer in the desktop layer, 2 it's been hidden, 3 the desktop picture or the icons are in the wrong place around it
static napi_value Health(napi_env env, napi_callback_info info) {
  int64_t hv[1] = {0}; args(env, info, 1, hv, NULL);
  HWND h = (HWND)(intptr_t)hv[0];
  Layer l = find_layer(0);
  int why = 0;
  if (!FindWindowW(L"Progman", NULL)) why = 0; // Explorer is restarting; wait for it
  else if (!l.parent || GetAncestor(h, GA_PARENT) != l.parent) why = 1;
  else if (!IsWindowVisible(h)) why = 2;
  else if (l.icons) {
    int under_icons = 0;
    for (HWND a = h; (a = GetWindow(a, GW_HWNDPREV));) {
      wchar_t cls[64] = L""; GetClassNameW(a, cls, 64);
      if (a == l.icons) under_icons = 1;
      else if (!wcscmp(cls, L"WorkerW") && IsWindowVisible(a)) why = 3;
    }
    if (!under_icons) why = 3;
  }
  napi_value out; p_napi_create_int64(env, why, &out); return out;
}
// cover() -> 'fullscreen' | 'maximized' | null for whatever app is in front
static napi_value Cover(napi_env env, napi_callback_info info) {
  static const wchar_t *shell[] = { L"Progman", L"WorkerW", L"Shell_TrayWnd", L"Shell_SecondaryTrayWnd", L"XamlExplorerHostIslandWindow",
    L"MultitaskingViewFrame", L"ForegroundStaging", L"Windows.UI.Core.CoreWindow" };
  const char *kind = NULL; HWND h = GetForegroundWindow(); wchar_t cls[256] = L"";
  if (h) GetClassNameW(h, cls, 256);
  for (size_t i = 0; h && i < sizeof shell / sizeof *shell; i++) if (!wcscmp(cls, shell[i])) h = NULL;
  RECT r; MONITORINFO mi = { .cbSize = sizeof mi };
  if (h && GetWindowRect(h, &r) && GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mi)) {
    RECT m = mi.rcMonitor;
    if (IsZoomed(h) && (GetWindowLongPtrW(h, GWL_STYLE) & WS_CAPTION) == WS_CAPTION) kind = "maximized";
    else if (r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom) kind = "fullscreen";
    else if (IsZoomed(h)) kind = "maximized";
  }
  napi_value out;
  if (kind) p_napi_create_string_utf8(env, kind, NAPI_AUTO_LENGTH, &out); else p_napi_get_null(env, &out);
  return out;
}
// covers(x, y, w, h) -> is that whole screen behind an app's window? Only solid windows count: see-through overlays don't.
typedef struct { RECT r; HMONITOR mon; HWND front; int hit; } Cov;
typedef HRESULT (WINAPI *GetAttr)(HWND, DWORD, PVOID, DWORD);
static GetAttr get_attr(void) {
  static GetAttr f; static int asked;
  if (!asked) { asked = 1; HMODULE m = LoadLibraryW(L"dwmapi.dll"); if (m) f = (GetAttr)(void *)GetProcAddress(m, "DwmGetWindowAttribute"); }
  return f;
}
static BOOL CALLBACK covering(HWND h, LPARAM lp) {
  Cov *c = (Cov *)lp; RECT r; DWORD cloaked = 0; wchar_t cls[64] = L"";
  if (!IsWindowVisible(h) || IsIconic(h)) return TRUE;
  if (GetWindowLongPtrW(h, GWL_EXSTYLE) & (WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW)) return TRUE;
  int full = h == c->front && GetWindowRect(h, &r) && r.left <= c->r.left && r.top <= c->r.top && r.right >= c->r.right && r.bottom >= c->r.bottom;
  if (!full && !(IsZoomed(h) && MonitorFromWindow(h, MONITOR_DEFAULTTONULL) == c->mon)) return TRUE;
  GetClassNameW(h, cls, 64);
  if (!wcscmp(cls, L"Progman") || !wcscmp(cls, L"WorkerW") || !wcscmp(cls, L"XamlExplorerHostIslandWindow") || !wcscmp(cls, L"MultitaskingViewFrame") || !wcscmp(cls, L"ForegroundStaging")) return TRUE;
  GetAttr attr = get_attr();
  if (!attr || attr(h, 14 /* DWMWA_CLOAKED */, &cloaked, sizeof cloaked) || cloaked) return TRUE; // on another virtual desktop, or asleep
  c->hit = 1; return FALSE;
}
static napi_value Covers(napi_env env, napi_callback_info info) {
  int32_t r[4] = {0}; args(env, info, 0, NULL, r);
  Cov c = { { r[0], r[1], r[0] + r[2], r[1] + r[3] }, NULL, GetForegroundWindow(), 0 };
  POINT mid = { r[0] + r[2] / 2, r[1] + r[3] / 2 };
  c.mon = MonitorFromPoint(mid, MONITOR_DEFAULTTONULL);
  if (c.mon) EnumWindows(covering, (LPARAM)&c);
  napi_value out; p_napi_get_boolean(env, !!c.hit, &out); return out;
}
// apps() -> the .exe names of everything that has a window open. Only names, never window titles.
typedef struct { DWORD pid[512]; int n; } Pids;
static BOOL CALLBACK collect(HWND h, LPARAM lp) {
  Pids *p = (Pids *)lp; DWORD pid = 0;
  if (!IsWindowVisible(h) || GetWindowTextLengthW(h) == 0 || GetWindow(h, GW_OWNER)) return TRUE;
  GetWindowThreadProcessId(h, &pid);
  for (int i = 0; i < p->n; i++) if (p->pid[i] == pid) return TRUE;
  if (pid && p->n < 512) p->pid[p->n++] = pid;
  return TRUE;
}
static napi_value Apps(napi_env env, napi_callback_info info) {
  napi_value out; p_napi_create_array(env, &out);
  static Pids p; p.n = 0; EnumWindows(collect, (LPARAM)&p);
  HANDLE s = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
  if (s == INVALID_HANDLE_VALUE) return out;
  PROCESSENTRY32W e = { .dwSize = sizeof e }; uint32_t n = 0;
  for (BOOL ok = Process32FirstW(s, &e); ok; ok = Process32NextW(s, &e))
    for (int i = 0; i < p.n; i++) if (p.pid[i] == e.th32ProcessID) {
      napi_value name; p_napi_create_string_utf16(env, (const char16_t *)e.szExeFile, NAPI_AUTO_LENGTH, &name); p_napi_set_element(env, out, n++, name); break;
    }
  CloseHandle(s); return out;
}
// Redraws the normal desktop picture once the wallpaper is gone.
static napi_value Restore(napi_env env, napi_callback_info info) { SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, NULL, 0); return NULL; }

__declspec(dllexport) int32_t node_api_module_get_api_version_v1(void) { return 8; }
__declspec(dllexport) napi_value napi_register_module_v1(napi_env env, napi_value exports) {
  HMODULE host = GetModuleHandleW(NULL);
#define LOAD(n) if (!(p_##n = (__typeof__(p_##n))(void *)GetProcAddress(host, #n))) return exports;
  API(LOAD)
  struct { const char *n; napi_callback f; } fs[] = { {"attach", Attach}, {"place", Place}, {"alive", Alive}, {"cover", Cover}, {"restore", Restore}, {"apps", Apps}, {"health", Health}, {"covers", Covers} };
  for (int i = 0; i < 8; i++) { napi_value f; p_napi_create_function(env, fs[i].n, NAPI_AUTO_LENGTH, fs[i].f, NULL, &f); p_napi_set_named_property(env, exports, fs[i].n, f); }
  return exports;
}
