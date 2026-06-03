import { useState, useEffect } from 'react';

export default function WelcomePopup() {
  const [show, setShow] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua);
    const android = /Android/.test(ua);
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as any).standalone === true;

    setIsIOS(ios);
    setIsAndroid(android);
    setIsStandalone(standalone);

    const dismissed = localStorage.getItem('welcomeDismissed');
    if (!dismissed && !standalone && (ios || android)) {
      setShow(true);
    }
  }, []);

  const dismiss = () => {
    setShow(false);
    localStorage.setItem('welcomeDismissed', '1');
  };

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-md w-full p-6 animate-[slideUp_0.3s_ease-out]">
        <div className="text-center mb-4">
          <span className="text-5xl">{isIOS ? '📱' : '📲'}</span>
          <h2 className="text-xl font-bold mt-2 dark:text-gray-100">跑步训练助手</h2>
        </div>

        {isIOS && (
          <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300">
            <p className="text-center font-medium text-gray-800 dark:text-gray-200">
              苹果用户请使用网页版
            </p>
            <div className="bg-blue-50 dark:bg-blue-900/30 rounded-xl p-4 space-y-2 text-xs">
              <p className="font-medium text-blue-700 dark:text-blue-300">添加到主屏幕，像 App 一样使用：</p>
              <ol className="space-y-1 list-decimal list-inside text-blue-600 dark:text-blue-400">
                <li>点击 Safari 底部的 <strong>分享按钮</strong> (⎋)</li>
                <li>向下滑动找到 <strong>「添加到主屏幕」</strong></li>
                <li>点击右上角 <strong>「添加」</strong></li>
              </ol>
            </div>
            <p className="text-center text-xs text-gray-400">
              添加后可从主屏幕直接打开，支持离线使用
            </p>
          </div>
        )}

        {isAndroid && (
          <div className="space-y-3 text-sm text-gray-600 dark:text-gray-300">
            <p className="text-center font-medium text-gray-800 dark:text-gray-200">
              安卓用户可下载独立 App 使用
            </p>
            <a
              href="/download"
              onClick={() => dismiss()}
              className="block text-center bg-green-600 text-white font-medium px-6 py-3 rounded-xl hover:bg-green-700 transition-colors shadow-lg shadow-green-600/20"
            >
              📥 下载 Android 手机软件
            </a>
            <p className="text-center text-xs text-gray-400">
              或使用 Chrome 菜单 → 「添加到主屏幕」安装网页版
            </p>
          </div>
        )}

        <button
          onClick={dismiss}
          className="mt-4 w-full py-2 text-sm text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          关闭
        </button>
      </div>

      <style>{`
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(40px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}
