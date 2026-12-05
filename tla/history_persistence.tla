---- MODULE history_persistence ----
\* 隐式并发状态机：历史快照的 IndexedDB 持久化。
\* 真实代码：src/plugins/utils/indexedDB.ts:118-169（writeQueue / saveSnapshots）、
\*           src/history/persistence.ts:60-76（$subscribe 每次 mutation 触发 saveSnapshots）。
\* 两次 await 之间（readAllKeys -> transaction -> waitForTransaction），
\* 另一次保存请求完全可以插进来。
EXTENDS Naturals, TLC

CONSTANTS MaxVersion, Serialize

VARIABLES pending, writing, persisted, maxPersisted, produced

vars == <<pending, writing, persisted, maxPersisted, produced>>

Init == /\ pending = {}
        /\ writing = {}
        /\ persisted = 0
        /\ maxPersisted = 0
        /\ produced = 0

\* 一次用户操作产生一个新版本的快照，进入待写集合
Produce == /\ produced < MaxVersion
           /\ produced' = produced + 1
           /\ pending' = pending \union {produced + 1}
           /\ UNCHANGED <<writing, persisted, maxPersisted>>

\* 开始一次写入。Serialize 为真时模拟 writeQueue：同时只有一个在途写入，
\* 且只能取版本号最小的那个（FIFO）。关掉它就允许并发乱序完成。
Begin(v) == /\ v \in pending
            /\ \/ ~Serialize
               \/ /\ writing = {}
                  /\ \A w \in pending : v <= w
            /\ writing' = writing \union {v}
            /\ pending' = pending \ {v}
            /\ UNCHANGED <<produced, persisted, maxPersisted>>

\* 写入完成：IndexedDB 里的值变成该版本。后完成的旧版本会覆盖新版本。
Complete(v) == /\ v \in writing
               /\ writing' = writing \ {v}
               /\ persisted' = v
               /\ maxPersisted' = IF v > maxPersisted THEN v ELSE maxPersisted
               /\ UNCHANGED <<pending, produced>>

\* 写失败是显式动作：丢弃在途写并重新入队，不藏在分支里。
FailWrite(v) == /\ v \in writing
                /\ writing' = writing \ {v}
                /\ pending' = pending \union {v}
                /\ UNCHANGED <<produced, persisted, maxPersisted>>

Next == \/ Produce
        \/ \E v \in 1..MaxVersion : Begin(v) \/ Complete(v) \/ FailWrite(v)

Spec == Init /\ [][Next]_vars

\* 系统自己的承诺：持久化版本从不倒退（旧写不能覆盖新写）。
NoRegression == persisted = maxPersisted

====
