/**
 * The simulated Android 14 comes with a web view from May 2023 (version 113) that nothing updates there. It fetches
 * Google's fonts by itself for any page and can keep that line open, so Android closes the app whenever Google's
 * services restart. Web views from 2024 on (124, 133 and 149 tried) let go of it, and phones update theirs.
 * This switches the fetching off on that one web view, before the app opens. Real phones never read this file, and
 * google-line-check.yml keeps testing the newer ones as they are.
 * @param {(command: string) => string} sh runs a command on the simulated phone
 */
export function quietOldWebView(sh) {
  const version = Number(sh("dumpsys webviewupdate").match(/Current WebView package[^(]*\([^)]*\): \([^,]+, (\d+)\./)?.[1]);
  if (version !== 113) return;
  sh("echo '_ --disable-features=AndroidDownloadableFontsMatching,GMSCoreEmoji,FontSrcLocalMatching' > /data/local/tmp/webview-command-line; chmod 644 /data/local/tmp/webview-command-line");
  console.log("CHECK web view 113 is told not to fetch Google's fonts");
}
