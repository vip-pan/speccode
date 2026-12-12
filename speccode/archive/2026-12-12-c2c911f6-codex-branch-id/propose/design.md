# design — Codex 分支命名加入 8 位十六进制标识

## Context

- 现状命名:`worktree.mjs:33` `branch = branchPrefix + slug + '-' + type`;测试分支 `lifecycle.mjs:247` `kind === 'test' ? names.branchPrefix + TEST_SLUG : names.branch`(TEST_SLUG 固定 'speccode-test',:517 以 kind='test' 创建)。
- 归属不靠分支名:marker(speccode-codex-worktree.json,git admin dir)+ 父清单行完整分支名;因此改名不影响归属,只需同步测试与文档。
- 适配器自包含:只 import `../lib/config.mjs` 与 `../lib/detect.mjs`,不经引擎 PATH。

## Goals

- 分支名自身携带身份位:8 位小写十六进制,slug 前、type 后缀收尾;子复用父标识,测试分支标识在创建时独立生成,父子关系由编号表达(对齐主链路)。
- 撞名有界重试;模式守卫防平行 feature。
- 守卫测试与门面文档同步,零漂移。

## Non-Goals

- 不动引擎、其他宿主、归属校验机制、宿主配置读取;不引入任何注册表;不改 Codex marker schema。

## Decisions

1. **标识来源 = 适配器内 crypto 随机**(`node:crypto` randomBytes→hex,截 8 位小写)。被否备选:调引擎 `new-branch-id`——适配器须保自包含(Codex marketplace 包独立安装,引擎 PATH 不保证在场)。
2. **子变更复用父标识;测试分支标识在创建时独立生成**。被否备选:子变更另生成新标识——父子关系无法从分支名表达,偏离主链路拓扑哲学。测试检出是 trunk 基的全仓单例(create-test 无 feature 上下文、rebuild 保留原名),把标识绑到 feature 会随重建陈化,故测试分支的标识在创建时独立生成。
3. **保留模式守卫**:创建前按「前缀 + slug + '-' + 类型」模式查既有分支,命中即拒。理由:随机标识使分支名必然不同,仅查全名会让失败重跑静默造出平行 feature;模式守卫是语义级去重。测试分支守卫同理(同 feature 的测试检出已存在时按既有归属检查拒绝)。
4. **测试分支带标识**(用户裁决,推翻「测试分支保持固定名」的推荐):`<prefix><id>-speccode-test`,标识在创建时独立生成(不绑单个 feature,见决策②);标识随创建而异,天然免撞名;归属仍由路径与 marker 决定。
5. **父标识解析 = 前缀后的定长 8 位切片**。被否备选:marker 增存 id 字段——marker 已存父分支全名,id 可无注册表派生,免 schema 变更与旧 marker 迁移。
6. **纯函数测试注入**:命名生成拆纯函数(buildBranchName(prefix,id,slug,type) / genId(random)),测试注入固定 id,不 mock crypto、不 sleep 重试。

## Risks

- **标识与既有分支撞名**(概率 ~2^-32,且 branchFree 拦截)→ 有界重试(如 ≤5 次)后明确停止,不无限循环。
- **测试面广**:codex-worktree / codex-lifecycle 两套守卫钉着命名断言 → 同 PR 全量更新,以固定注入 id 保持断言确定性。
- **文档护栏**:host-mapping/codex.md 示例含命名形态,docs-alignment 类守卫可能钉句 → 改动后全量跑测试确认,不凭记忆改。

## Open Questions

(无——四项裁决均由用户 m00047 拍板。)
