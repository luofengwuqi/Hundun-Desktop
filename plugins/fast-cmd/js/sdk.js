    // ========== PluginSDK: playSound ==========
    const _validSoundNames = new Set([
      'click', 'change', 'OK', 'exit', 'error', 'bengbeng', 'loading', 'home', 'setting'
    ]);

    // 音量/静音设置: 取自母程序 (经主进程镜像下发, 见 plugin-preload.js 的 hundun.sound)
    // 修复: 旧版硬编码 audio.volume = 0.5, 无视用户音量滑块与静音开关 ——
    //       用户调低音量后进入子程序音效"莫名其妙变大", 静音也会响
    let _soundSettings = (() => {
      try {
        if (window.hundun && window.hundun.sound && window.hundun.sound.getSettings) {
          return window.hundun.sound.getSettings();
        }
      } catch (e) { /* ignore */ }
      return { soundEnabled: true, volume: 50 };
    })();
    try {
      if (window.hundun && window.hundun.sound && window.hundun.sound.onSettingsChanged) {
        window.hundun.sound.onSettingsChanged((s) => { _soundSettings = s; });
      }
    } catch (e) { /* ignore */ }

    // 计算本次播放音量 (0~1); 静音或音量为 0 时返回 0
    const _resolveSoundVolume = () => {
      if (!_soundSettings || _soundSettings.soundEnabled === false) return 0;
      const v = Number(_soundSettings.volume);
      if (!Number.isFinite(v)) return 0.5;
      return Math.max(0, Math.min(100, v)) / 100;
    };

    const playSound = async (name) => {
      const volume = _resolveSoundVolume();
      if (volume <= 0 || !_validSoundNames.has(name)) return;
      try {
        if (window.hundun && window.hundun.host && window.hundun.host.playSound) {
          await window.hundun.host.playSound(name);
        }
      } catch (_) {}
    };

    // ========== returnToParent ==========
    const returnToParent = async () => {
      if (window.hundun && window.hundun.host && window.hundun.host.returnToParent) {
        await window.hundun.host.returnToParent();
      } else if (window.hundun && window.hundun.window && window.hundun.window.close) {
        await window.hundun.window.close();
      } else {
        window.close();
      }
    };
