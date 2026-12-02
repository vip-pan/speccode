# demo.tape — speccode README「See It in Action」GIF 源文件
# 重生成:vhs docs/assets/demo.tape(仓库根执行;需 vhs + ttyd + ffmpeg)
# 诚实级别:脚本化会话重放,README 两版的 caption 明示 condensed;transcript 的每一行都能在末帧看到(applying 一行是 proposing 输出里的静态提示行,不键入)
# 约束:画面内容不含版本号与测试数量字面量;命令顺序与 README 的 console 块一致
# 实现注记:除 Setup source 会话脚本的一行外,录制期间不键入任何输出文本或辅助命令——
#   每条「命令」是会话脚本 docs/assets/demo.sh 里斜杠命名的 shell 函数,回车后把自己那一行重写成提示符形态再打印输出;
#   vhs 0.11 的字符串里不能内嵌双引号,Hide 也不隐藏键入;箭头字形(U+2192)字体缺字形,一律用 ->。
# 清理:渲染不在 CWD 留下任何文件
Output docs/assets/demo.gif

Set FontSize 18
Set Width 1150
Set Height 800
Set Padding 42
Set Margin 0
Set LineHeight 1.3
Set Framerate 24
Set Theme "TokyoNight"
Set TypingSpeed 35ms
Set CursorBlink false
Set Shell "bash"

# Setup:最小提示符 + 会话脚本里的 7 个「命令」函数(1ms 快速键入,脚本末尾 clear)
Type@1ms ". docs/assets/demo.sh" Enter
Sleep 400ms

# 1. init
Type@35ms "/speccode:init" Enter
Sleep 1400ms

# 2. creating-feature(编号 feature worktree + 清单)
Type@35ms "/speccode:creating-feature" Enter
Sleep 1500ms

# 3. creating-worktree(从 feature 切出子变更)
Type@35ms "/speccode:creating-worktree" Enter
Sleep 1500ms

# 4. proposing → applying → requesting-code-review(文档流,压缩为两行)
Type@35ms "/speccode:proposing" Enter
Sleep 1700ms

# 5. status(只读、按位置自适应)
Type@35ms "/speccode:status" Enter
Sleep 1700ms

# 6. finishing-worktree(本地 squash + trailer)
Type@35ms "/speccode:finishing-worktree" Enter
Sleep 1500ms

# 7. finishing-feature(单 PR → trunk;末帧是整段会话的总结,多停一会儿)
Type@35ms "/speccode:finishing-feature" Enter
Sleep 4s
