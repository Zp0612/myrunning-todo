export default function AppDownload() {
  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-bold mb-6">📱 下载手机 App</h1>

      {/* Android */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <span className="text-3xl">🤖</span>
          <div>
            <h2 className="font-semibold text-lg dark:text-gray-200">Android 软件端</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">独立 App，离线可用</p>
          </div>
        </div>

        <a
          href="/download/RunningHelper.apk"
          download
          className="block text-center bg-green-600 text-white font-medium px-6 py-3 rounded-xl hover:bg-green-700 transition-colors mb-3"
        >
          📥 下载 APK 安装包
        </a>

        <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4 text-sm text-gray-600 dark:text-gray-300 space-y-1">
          <p className="font-medium">安装说明：</p>
          <ol className="list-decimal list-inside space-y-0.5 text-xs">
            <li>下载 APK 文件到手机</li>
            <li>打开手机「设置 → 安全 → 允许安装未知来源应用」</li>
            <li>点击 APK 文件安装</li>
            <li>首次打开需要允许「显示在其他应用上层」权限（用于计时器浮动窗口）</li>
          </ol>
        </div>

        <p className="text-xs text-gray-400 mt-3">
          如果 APK 文件不存在，请先在电脑上运行 <code className="bg-gray-100 dark:bg-gray-600 px-1 rounded">build-apk.bat</code> 构建。
        </p>
      </div>

      {/* iOS */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center gap-3 mb-4">
          <span className="text-3xl">🍎</span>
          <div>
            <h2 className="font-semibold text-lg dark:text-gray-200">苹果 iOS 网页版</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">添加到主屏幕，像 App 一样使用</p>
          </div>
        </div>
        <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg p-4 text-sm">
          <ol className="list-decimal list-inside space-y-1 text-blue-700 dark:text-blue-300 text-xs">
            <li>用 <strong>Safari</strong> 打开此网页</li>
            <li>点击底部的 <strong>分享按钮</strong> ⎋</li>
            <li>滑动找到「<strong>添加到主屏幕</strong>」</li>
            <li>点击「<strong>添加</strong>」完成</li>
          </ol>
        </div>
      </div>

      {/* Web */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6">
        <h2 className="font-semibold dark:text-gray-200 mb-2">💻 桌面网页版</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          直接在浏览器中使用全部功能。支持 Chrome、Edge、Firefox 等现代浏览器。
        </p>
      </div>
    </div>
  );
}
