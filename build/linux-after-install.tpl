#!/bin/bash

if type update-alternatives 2>/dev/null >&1; then
    # Remove previous link if it doesn't use update-alternatives
    if [ -L '/usr/bin/${executable}' -a -e '/usr/bin/${executable}' -a "`readlink '/usr/bin/${executable}'`" != '/etc/alternatives/${executable}' ]; then
        rm -f '/usr/bin/${executable}'
    fi
    update-alternatives --install '/usr/bin/${executable}' '${executable}' '/opt/${sanitizedProductName}/${executable}' 100 || ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
else
    ln -sf '/opt/${sanitizedProductName}/${executable}' '/usr/bin/${executable}'
fi

# SUID chrome-sandbox for Electron 5+
chmod 4755 '/opt/${sanitizedProductName}/chrome-sandbox' || true

if hash update-mime-database 2>/dev/null; then
    update-mime-database /usr/share/mime || true
fi

if hash update-desktop-database 2>/dev/null; then
    update-desktop-database /usr/share/applications || true
fi

# ========== .txt / .md 文件图标 (决策80) ==========
# 把随包携带的 hicolor 图标集装进系统图标主题, 让「以 HundunDesktop 为默认」的
# .txt / .md 文件显示成文档图标, 而不是应用图标 (馄饨)。
# 图标随 extraResources 打包到 /opt/${sanitizedProductName}/resources/file-icons/hicolor
ICONS_SRC="/opt/${sanitizedProductName}/resources/file-icons/hicolor"
ICONS_DST="/usr/share/icons/hicolor"
if [ -d "${ICONS_SRC}" ]; then
  for size_dir in "${ICONS_SRC}"/*x*; do
    [ -d "${size_dir}" ] || continue
    size_name=$(basename "${size_dir}")
    mkdir -p "${ICONS_DST}/${size_name}/mimetypes"
    cp -f "${size_dir}/mimetypes/"*.png "${ICONS_DST}/${size_name}/mimetypes/" 2>/dev/null || true
  done
  if hash gtk-update-icon-cache 2>/dev/null; then
    gtk-update-icon-cache -f -t "${ICONS_DST}" >/dev/null 2>&1 || true
  fi
fi
