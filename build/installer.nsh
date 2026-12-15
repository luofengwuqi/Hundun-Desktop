; ========== HundunDesktop NSIS 自定义脚本 ==========
; 决策63: Windows 数据不再放安装目录 (改为 %APPDATA%\<包名>), 但已发布的旧版
; 仍把数据写在 <安装目录>\user-data, 而 NSIS 卸载器会 `RMDir /r $INSTDIR`,
; 覆盖安装 (升级) 时这个旧卸载器会先跑 —— 数据在装新文件之前就没了。
;
; customInit 在 .onInit 里、install Section 之前执行 (先于 uninstallOldVersion),
; 所以这里有机会在旧卸载器动手前把 user-data 复制到系统 userData 目录。
; 只复制不删除: 旧目录留着, 由用户自行清理 (数据安全优先)。
!macro customInit
  ${If} ${FileExists} "$INSTDIR\user-data\*.*"
    DetailPrint "Backing up legacy user-data: $INSTDIR\user-data -> $APPDATA\${APP_PACKAGE_NAME}"
    ; xcopy 递归复制 (/E 含空目录, /I 目标按目录处理, /Y 覆盖, /Q 静默)
    nsExec::ExecToLog '"$SYSDIR\xcopy.exe" /E /I /Y /Q "$INSTDIR\user-data" "$APPDATA\${APP_PACKAGE_NAME}"'
    Pop $0
    ; 失败也继续安装: 复制失败不该让安装中断 (仅日志留痕)
    ${If} $0 != 0
      DetailPrint "WARNING: legacy user-data backup exited with code $0"
    ${EndIf}
  ${EndIf}
!macroend

; ========== 系统「打开方式」候选 (决策77) + 文件图标 (决策80) ==========
; 目标: 在资源管理器的「打开方式」和「选择其他应用」里出现 HundunDesktop,
;       但**不抢默认关联** —— 抢 .txt 默认程序属于流氓行为, 默认给谁由用户自己选。
; 决策80: 用户若把本程序设为 .txt / .md 默认应用, 文件图标不再显示馄饨 (exe,0),
;         而是随包释放的文档图标 (build/file-icons/*.ico → $INSTDIR\file-icons\)。
; 因此不用 electron-builder 的 fileAssociations (它的 APP_ASSOCIATE 宏会直接
; 改写 Software\Classes\.<ext> 的默认值), 改成只写 OpenWithProgids:
;   1) Software\Classes\.<ext>\OpenWithProgids\<ProgID>       → 「打开方式」列表
;   2) Software\Classes\<ProgID>\shell\open\command           → 选中后的命令行
;   3) Software\Classes\Applications\<exe>\SupportedTypes     → 「选择其他应用」列表
!macro customInstall
  ; 文件图标 (决策80): extraResources 落在 resources\file-icons, 复制一份到安装根目录供 DefaultIcon 引用
  CreateDirectory "$INSTDIR\file-icons"
  CopyFiles /SILENT "$INSTDIR\resources\file-icons\md.ico" "$INSTDIR\file-icons\md.ico"
  CopyFiles /SILENT "$INSTDIR\resources\file-icons\txt.ico" "$INSTDIR\file-icons\txt.ico"

  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}" "FriendlyAppName" "HundunDesktop"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  ; 纯文本
  WriteRegStr SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "HundunDesktop.txt" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.txt" "" "Text Document"
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.txt\DefaultIcon" "" "$INSTDIR\file-icons\txt.ico,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.txt\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".txt" ""

  ; Markdown
  WriteRegStr SHELL_CONTEXT "Software\Classes\.md\OpenWithProgids" "HundunDesktop.md" ""
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.md" "" "Markdown Document"
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.md\DefaultIcon" "" "$INSTDIR\file-icons\md.ico,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\HundunDesktop.md\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".md" ""

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend

!macro customUnInstall
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.txt\OpenWithProgids" "HundunDesktop.txt"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.md\OpenWithProgids" "HundunDesktop.md"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".txt"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}\SupportedTypes" ".md"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\Applications\${APP_EXECUTABLE_FILENAME}"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\HundunDesktop.txt"
  DeleteRegKey SHELL_CONTEXT "Software\Classes\HundunDesktop.md"
  RMDir /r "$INSTDIR\file-icons"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
!macroend
