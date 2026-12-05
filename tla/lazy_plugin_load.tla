---- MODULE lazy_plugin_load ----
\* 隐式并发状态机：懒加载插件的并发去重。
\* 真实代码：src/plugins/registry.ts:680-...（loadPlugin）。
\* 第一次检查 this.plugins.get(id) 与取 loadingPromises 之间隔着 await，
\* 两个并发请求都能通过第一道检查，各自执行 loader 并各自注册。
EXTENDS Naturals, TLC

CONSTANTS MaxConcurrent, Dedup

VARIABLES inFlight, committed

vars == <<inFlight, committed>>

Init == /\ inFlight = 0
        /\ committed = 0

\* committed = 0 表示「尚未注册」，对应真实代码里 this.plugins.get(id) 返回空。
\* Dedup 为真时模拟 loadingPromises：已有在途加载就不再发起第二个。
StartLoad == /\ committed = 0
             /\ inFlight < MaxConcurrent
             /\ ~Dedup \/ inFlight = 0
             /\ inFlight' = inFlight + 1
             /\ UNCHANGED committed

\* loader 返回并通过校验后注册一次插件
CompleteLoad == /\ inFlight > 0
                /\ inFlight' = inFlight - 1
                /\ committed' = committed + 1

\* loader 抛错是显式动作：在途数减一，没有产生注册。
FailLoad == /\ inFlight > 0
            /\ inFlight' = inFlight - 1
            /\ UNCHANGED committed

Next == StartLoad \/ CompleteLoad \/ FailLoad

Spec == Init /\ [][Next]_vars

\* 系统自己的承诺：同一个插件 id 最多被注册一次。
NoDuplicateRegistration == committed <= 1

====
