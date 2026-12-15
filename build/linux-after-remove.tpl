#!/bin/bash

# Delete the link to the binary
if type update-alternatives >/dev/null 2>&1; then
    update-alternatives --remove '${executable}' '/usr/bin/${executable}'
else
    rm -f '/usr/bin/${executable}'
fi

# ========== 移除 .txt / .md 文件图标 (决策80) ==========
for size_dir in /usr/share/icons/hicolor/*x*; do
  [ -d "${size_dir}/mimetypes" ] || continue
  rm -f "${size_dir}/mimetypes/text-x-markdown.png" "${size_dir}/mimetypes/text-plain.png" 2>/dev/null || true
done
if hash gtk-update-icon-cache 2>/dev/null; then
  gtk-update-icon-cache -f -t /usr/share/icons/hicolor >/dev/null 2>&1 || true
fi
