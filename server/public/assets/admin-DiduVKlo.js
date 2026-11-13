import"./modulepreload-polyfill-B5Qt9EMX.js";const R="we-chat-admin-token",Q="123456",Y=document.getElementById("app"),d={token:localStorage.getItem(R)||"",tab:"dashboard",stats:null,users:[],messages:[],groups:[],ungrouped:[],eligible:[],editGroupId:null,editUserId:null,batchNames:"",batchResult:null,convData:{conversations:[],byUser:[],byPeer:[],summary:{}},callData:{sessions:[],byUser:[],byPeer:[],events:[],summary:{}},period:"7d",customFrom:"",customTo:"",userFilter:{name:"",groupId:"",leaderId:"",deputyId:""},err:""},H=(()=>{try{return new Intl.Collator("zh-CN",{sensitivity:"base",numeric:!0})}catch{return null}})();function F(e){return(e||[]).slice().sort((t,u)=>{const n=String(t.displayName||t.username||""),c=String(u.displayName||u.username||"");return H?H.compare(n,c):n.localeCompare(c,"zh-CN")})}function X(e){return e!=null&&e.isSuperAdmin?[]:Array.isArray(e==null?void 0:e.groups)&&e.groups.length?e.groups:e!=null&&e.groupId?[{id:e.groupId,name:e.groupName,role:e.groupRole}]:[]}function J(e){if(e!=null&&e.isSuperAdmin)return 0;const t=new Set(X(e).map(u=>u.role));return t.has("leader")?1:t.has("deputy")?2:t.has("member")?3:4}function Z(e,t){const u=String(t.name||"").trim().toLowerCase(),n=t.groupId||"",c=t.leaderId||"",f=t.deputyId||"";let h=(e||[]).filter(m=>{if(u&&!`${m.username||""} ${m.displayName||""}`.toLowerCase().includes(u))return!1;const p=X(m);if(n&&(m.isSuperAdmin||!p.some(b=>b.id===n)))return!1;if(c==="__leaders__"){if(!p.some(b=>b.role==="leader"))return!1}else if(c&&m.id!==c)return!1;if(f==="__deputies__"){if(!p.some(b=>b.role==="deputy"))return!1}else if(f&&m.id!==f)return!1;return!0});return h=h.slice().sort((m,p)=>{const b=J(m),v=J(p);if(b!==v)return b-v;const q=String(m.displayName||m.username||""),I=String(p.displayName||p.username||"");return H?H.compare(q,I):q.localeCompare(I,"zh-CN")}),h}async function L(e,t={}){const u={"Content-Type":"application/json",...t.headers||{}};d.token&&(u.Authorization=`Bearer ${d.token}`);const n=await fetch(e,{...t,headers:u}),c=await n.json().catch(()=>({}));if(!n.ok)throw new Error(c.error||n.statusText);return c}function ee(e){const t={pending:["待审核","badge-pending"],approved:["已通过","badge-approved"],rejected:["已拒绝","badge-rejected"]},[u,n]=t[e]||[e,"badge-pending"];return`<span class="badge ${n}">${u}</span>`}function j(e){if(!e)return"—";try{return new Date(e).toLocaleString()}catch{return e}}function _(e){const t=Math.max(0,Math.floor(Number(e)||0));if(t<60)return`${t}秒`;const u=Math.floor(t/3600),n=Math.floor(t%3600/60),c=t%60;return u>0?`${u}小时${n}分${c}秒`:`${n}分${c}秒`}function te(e){return{ringing:"振铃中",active:"通话中",ended:"已结束",missed:"未接通",rejected:"已拒接"}[e]||e}function ae(e,t,u){const n=new Date,c=n.toISOString();if(e==="all")return{};if(e==="custom"){const m=t?new Date(t).toISOString():void 0;let p;if(u){const b=new Date(u);/^\d{4}-\d{2}-\d{2}$/.test(u)&&b.setHours(23,59,59,999),p=b.toISOString()}return{from:m,to:p}}if(e==="today"){const m=new Date(n);return m.setHours(0,0,0,0),{from:m.toISOString(),to:c}}const f=e==="30d"?30:7;return{from:new Date(n.getTime()-f*24*3600*1e3).toISOString(),to:c}}function U(e){return Math.max(0,Math.floor(Number(e)||0)).toLocaleString("zh-CN")}async function C(){const e=ae(d.period,d.customFrom,d.customTo),t=new URLSearchParams;e.from&&t.set("from",e.from),e.to&&t.set("to",e.to);const u=t.toString()?`?${t}`:"",[n,c,f,h,m,p]=await Promise.all([L("/api/admin/stats"),L("/api/admin/users"),L(`/api/admin/conversations${u}`),L("/api/admin/messages"),L(`/api/admin/calls${u}`),L("/api/admin/groups")]);d.stats=n.stats,d.users=c.users,d.convData=f,d.messages=h.messages,d.callData=m,d.groups=p.groups||[],d.ungrouped=p.ungrouped||[],d.eligible=p.eligible||[]}function B(){Y.innerHTML=`
    <div class="login-wrap">
      <div class="card">
        <h1>恰恰 管理后台</h1>
        <p class="sub">超级管理员 admin / 123456 · 审核与分组（不看内容）</p>
        <label>管理员账号</label>
        <input id="user" autocomplete="username" />
        <label>密码</label>
        <input id="pass" type="password" autocomplete="current-password" />
        <button class="btn btn-primary" id="go">登录</button>
        <div class="err" id="err"></div>
        <p class="sub" style="margin-top:14px;margin-bottom:0">
          <a href="/" style="color:var(--green);font-weight:600">返回聊天</a>
        </p>
      </div>
    </div>`,document.getElementById("go").onclick=async()=>{const e=document.getElementById("err");e.textContent="";try{const t=await L("/api/admin/login",{method:"POST",body:JSON.stringify({username:document.getElementById("user").value.trim(),password:document.getElementById("pass").value})});d.token=t.token,localStorage.setItem(R,d.token),await C(),g()}catch(t){e.textContent=t.message||"登录失败"}}}function z(e,t){e.querySelectorAll("[data-period]").forEach(n=>{n.onclick=async()=>{d.period=n.dataset.period,d.period!=="custom"?await t():g()}});const u=e.querySelector("#applyPeriod");u&&(u.onclick=async()=>{var n,c;d.customFrom=((n=e.querySelector("#fromDate"))==null?void 0:n.value)||"",d.customTo=((c=e.querySelector("#toDate"))==null?void 0:c.value)||"",d.period="custom",await t()})}function K(){const t=[["today","今天"],["7d","近7天"],["30d","近30天"],["all","全部"],["custom","自定义"]].map(([n,c])=>`<button type="button" class="chip ${d.period===n?"active":""}" data-period="${n}">${c}</button>`).join(""),u=d.period==="custom"?`<div class="period-custom">
        <label>起 <input type="date" id="fromDate" value="${o(d.customFrom)}" /></label>
        <label>止 <input type="date" id="toDate" value="${o(d.customTo)}" /></label>
        <button type="button" class="btn btn-sm btn-ok" id="applyPeriod">查询</button>
      </div>`:"";return`<div class="period-bar"><span class="period-label">时间周期</span>${t}${u}</div>`}function x(e){const t=(e==null?void 0:e.displayName)||(e==null?void 0:e.username)||"";return!(e!=null&&e.username)||t===e.username?t:`${t}（${e.username}）`}function V(e,t){let u=0;for(const n of e)if(n===t[u]&&(u+=1),u>=t.length)return!0;return!1}function se(e,t,u=20){const n=String(t||"").trim().toLowerCase(),c=[];for(const f of e||[]){const h=String(f.displayName||"").toLowerCase(),m=String(f.username||"").toLowerCase();let p=0;n?h===n||m===n?p=100:h.startsWith(n)||m.startsWith(n)?p=80:h.includes(n)||m.includes(n)?p=60:(V(h,n)||V(m,n))&&(p=40):p=1,p&&c.push({u:f,score:p})}return c.sort((f,h)=>h.score!==f.score?h.score-f.score:String(f.u.displayName||f.u.username||"").localeCompare(String(h.u.displayName||h.u.username||""),"zh-CN")),c.slice(0,u).map(f=>f.u)}function de(e){return String(e||"").split(/[\r\n,，;；、]+/).map(t=>t.trim()).filter(Boolean)}function W(e,t,u){const n=[],c=[],f=new Set;for(const h of de(e)){const m=h.toLowerCase(),p=(t||[]).filter(v=>String(v.username||"").toLowerCase()===m||String(v.displayName||"").toLowerCase()===m);if(!p.length){c.push({name:h,error:"没有这个账号"});continue}if(p.length>1){c.push({name:h,error:"有多名账号，请改用用户名"});continue}const b=p[0];if(u!=null&&u.has(b.id)){c.push({name:h,error:u.get(b.id)});continue}f.has(b.id)||(f.add(b.id),n.push(b.id))}return{ids:n,problems:c}}function O(e,t,u,n){if(!e||!t)return;const c=()=>{const h=se(u()||[],e.value);h.length?t.innerHTML=h.map(m=>`<button type="button" data-id="${o(m.id)}">${o(x(m))}</button>`).join(""):t.innerHTML='<div class="combo-empty">无匹配</div>',t.hidden=!1,t.querySelectorAll("[data-id]").forEach(m=>{m.onmousedown=p=>{p.preventDefault();const b=(u()||[]).find(v=>v.id===m.dataset.id)||h.find(v=>v.id===m.dataset.id);b&&(n(b),t.hidden=!0)}})};let f=!1;e.addEventListener("focus",()=>{f||c()}),e.addEventListener("compositionstart",()=>{f=!0}),e.addEventListener("compositionend",()=>{f=!1,delete e.dataset.id,c()}),e.addEventListener("input",h=>{f||h.isComposing||(delete e.dataset.id,c())}),e.addEventListener("blur",()=>{setTimeout(()=>{t.hidden=!0},160)})}function ie(e){var E,l,T,M,P;const t=d.editGroupId?d.groups.find(a=>a.id===d.editGroupId):null,u=d.groups.map(a=>{const i=(a.deputies||[]).length?(a.deputies||[]).map(s=>o(s.displayName||s.username)).join("、"):'<span class="muted">未设</span>';return`
    <tr>
      <td>${o(a.name)}</td>
      <td>${o(a.leaderName)} <span class="muted">(${o(a.leaderUsername)})</span></td>
      <td>${i}</td>
      <td>${a.memberCount}</td>
      <td>${j(a.createdAt)}</td>
      <td class="actions">
        <button class="btn btn-sm btn-ok" data-edit="${a.id}">编辑</button>
        <button class="btn btn-sm btn-bad" data-del="${a.id}">解散</button>
      </td>
    </tr>`}).join(""),n=new Set;if(t){n.add(t.leaderId);for(const a of t.deputies||[])n.add(a.id);for(const a of t.members||[])n.add(a.id)}const c=d.eligible||[],f=c.filter(a=>!n.has(a.id)),h=t?F(t.deputies||[]).map(a=>`
        <span class="member-chip">
          ${o(a.displayName||a.username)}
          <button type="button" data-rm-dep="${a.id}" title="移除副组长">×</button>
        </span>`).join(""):"",m=t?F(t.members||[]).map(a=>`
        <span class="member-chip">
          ${o(a.displayName||a.username)}
          <button type="button" data-rm="${a.id}" title="移除">×</button>
        </span>`).join(""):"";e.innerHTML=`
    <p class="note">每个分组同时是一个群聊：成员可在客户端「群聊」入口全员发言；成员变更即时影响群成员。群发消息按每人打开后各自开始焚毁计时。私聊通讯录可见性规则不变。账号可挂靠多个组；组可解散。可设多名副组长。组长可见组员/副组长与其他组长；副组长可见本组全部成员；组员可见组长与全部副组长。未入组仅能联系超管。</p>
    <div class="group-create">
      <h2 class="section-title" style="margin-top:0">新建分组</h2>
      <div class="form-row">
        <label>组名 <input id="newGroupName" placeholder="例如：一组" /></label>
      </div>
      <div class="form-row">
        <label>组长
          <div class="combo">
            <input id="newLeaderInput" type="search" placeholder="搜索姓名或用户名" autocomplete="off" />
            <div class="combo-menu" id="newLeaderMenu" hidden></div>
          </div>
        </label>
        <label>副组长
          <div class="combo">
            <input id="newDeputyInput" type="search" placeholder="搜索后点选，可多名" autocomplete="off" />
            <div class="combo-menu" id="newDeputyMenu" hidden></div>
          </div>
        </label>
      </div>
      <div class="member-list" id="newDeputyChips"></div>
      <div class="form-row">
        <label class="grow">组员
          <textarea id="newMemberText" class="batch-names" placeholder="每行一个姓名，或用逗号、顿号分隔。按显示名或用户名匹配。"></textarea>
        </label>
      </div>
      <div class="form-row">
        <label>搜索加入组员
          <div class="combo">
            <input id="newMemberInput" type="search" placeholder="搜索姓名或用户名后点选" autocomplete="off" />
            <div class="combo-menu" id="newMemberMenu" hidden></div>
          </div>
        </label>
        <button type="button" class="btn btn-sm btn-ok" id="createGroup">创建</button>
      </div>
      <div class="member-list" id="newMemberChips"></div>
    </div>
    <h2 class="section-title">分组列表</h2>
    ${u?`<div class="table-wrap"><table>
      <thead><tr><th>组名</th><th>组长</th><th>副组长</th><th>组员数</th><th>创建时间</th><th>操作</th></tr></thead>
      <tbody>${u}</tbody>
    </table></div>`:'<div class="empty">暂无分组</div>'}
    ${t?`
      <div class="group-edit">
        <h2 class="section-title">编辑：${o(t.name)}</h2>
        <div class="form-row">
          <label>组名 <input id="editName" value="${o(t.name)}" /></label>
          <label>组长
            <div class="combo">
              <input id="editLeaderInput" type="search" placeholder="搜索姓名或用户名" autocomplete="off" value="${o(t.leaderName||t.leaderUsername||"")}" data-id="${o(t.leaderId)}" />
              <div class="combo-menu" id="editLeaderMenu" hidden></div>
            </div>
          </label>
          <button type="button" class="btn btn-sm btn-ok" id="saveGroupMeta">保存</button>
          <button type="button" class="btn btn-sm btn-ghost" id="cancelEdit">取消</button>
        </div>
        <p class="note">副组长（可多名，点击 × 移除）</p>
        <div class="member-list">${h||'<span class="muted">暂无副组长</span>'}</div>
        <div class="form-row" style="margin-top:12px">
          <label>添加副组长
            <div class="combo">
              <input id="addDeputyInput" type="search" placeholder="搜索姓名或用户名" autocomplete="off" />
              <div class="combo-menu" id="addDeputyMenu" hidden></div>
            </div>
          </label>
          <button type="button" class="btn btn-sm btn-ok" id="addDeputyBtn">添加副组长</button>
        </div>
        <p class="note">组员（点击 × 移除；可同时挂靠其他组）</p>
        <div class="member-list">${m||'<span class="muted">暂无组员</span>'}</div>
        <div class="form-row" style="margin-top:12px">
          <label class="grow">批量加入组员
            <textarea id="batchMemberText" class="batch-names" placeholder="每行一个姓名，或用逗号、顿号分隔"></textarea>
          </label>
        </div>
        <div class="form-row">
          <label>搜索加入
            <div class="combo">
              <input id="addMemberInput" type="search" placeholder="搜索姓名或用户名" autocomplete="off" />
              <div class="combo-menu" id="addMemberMenu" hidden></div>
            </div>
          </label>
          <button type="button" class="btn btn-sm btn-ok" id="addMembersBatch">加入</button>
        </div>
      </div>`:""}`;const p=[],b=[],v=(a,i,s)=>{a&&(a.innerHTML=i.map(r=>`
      <span class="member-chip">
        ${o(x(r))}
        <button type="button" ${s}="${o(r.id)}" title="移除">×</button>
      </span>`).join(""))},q=()=>{const a=e.querySelector("#newDeputyChips");v(a,p,"data-rm-new-dep"),a==null||a.querySelectorAll("[data-rm-new-dep]").forEach(i=>{i.onclick=()=>{const s=p.findIndex(r=>r.id===i.dataset.rmNewDep);s>=0&&p.splice(s,1),q()}})},I=()=>{const a=e.querySelector("#newMemberChips");v(a,b,"data-rm-new-mem"),a==null||a.querySelectorAll("[data-rm-new-mem]").forEach(i=>{i.onclick=()=>{const s=b.findIndex(r=>r.id===i.dataset.rmNewMem);s>=0&&b.splice(s,1),I()}})},N=e.querySelector("#newLeaderInput");O(N,e.querySelector("#newLeaderMenu"),()=>{const a=new Set(p.map(i=>i.id).concat(b.map(i=>i.id)));return c.filter(i=>!a.has(i.id))},a=>{N.value=x(a),N.dataset.id=a.id});const k=e.querySelector("#newDeputyInput");O(k,e.querySelector("#newDeputyMenu"),()=>{const a=new Set([(N==null?void 0:N.dataset.id)||"",...p.map(i=>i.id),...b.map(i=>i.id)]);return c.filter(i=>i.id&&!a.has(i.id))},a=>{p.some(i=>i.id===a.id)||p.push(a),k.value="",delete k.dataset.id,q()});const D=e.querySelector("#newMemberInput");if(O(D,e.querySelector("#newMemberMenu"),()=>{const a=new Set([(N==null?void 0:N.dataset.id)||"",...p.map(i=>i.id),...b.map(i=>i.id)]);return c.filter(i=>i.id&&!a.has(i.id))},a=>{b.some(i=>i.id===a.id)||b.push(a),D.value="",delete D.dataset.id,I()}),(E=e.querySelector("#createGroup"))==null||E.addEventListener("click",async()=>{var y;const a=(N==null?void 0:N.dataset.id)||"";if(!a){alert("请搜索并选择组长");return}const i=new Map([[a,"已是组长"]]);for(const w of p)i.set(w.id,"已是副组长");const{ids:s,problems:r}=W(((y=e.querySelector("#newMemberText"))==null?void 0:y.value)||"",c,i);if(r.length){alert(r.map(w=>`${w.name}：${w.error}`).join(`
`));return}const $=[...new Set([...b.map(w=>w.id),...s])];try{await L("/api/admin/groups",{method:"POST",body:JSON.stringify({name:e.querySelector("#newGroupName").value.trim(),leaderId:a,deputyIds:p.map(w=>w.id),memberIds:$})}),await C(),g()}catch(w){alert(w.message||"创建失败")}}),e.querySelectorAll("[data-edit]").forEach(a=>{a.onclick=()=>{d.editGroupId=a.dataset.edit,g()}}),e.querySelectorAll("[data-del]").forEach(a=>{a.onclick=async()=>{const i=a.dataset.del,s=d.groups.find(y=>y.id===i),r=(s==null?void 0:s.name)||"该分组";if(await G({title:"解散分组",message:`确定解散「${r}」吗？`,detail:"本组挂靠将全部解除；成员若还在其他组，其他组不受影响。此操作不可恢复。",confirmText:"确认解散",cancelText:"取消",danger:!0}))try{await L(`/api/admin/groups/${i}`,{method:"DELETE"}),d.editGroupId===i&&(d.editGroupId=null),await C(),g()}catch(y){alert(y.message||"解散失败")}}}),(l=e.querySelector("#cancelEdit"))==null||l.addEventListener("click",()=>{d.editGroupId=null,g()}),t){const a=e.querySelector("#editLeaderInput");O(a,e.querySelector("#editLeaderMenu"),()=>{const r=new Set((t.deputies||[]).map(y=>y.id).concat((t.members||[]).map(y=>y.id))),$=c.filter(y=>!r.has(y.id));return t.leaderId&&!$.some(y=>y.id===t.leaderId)&&$.unshift({id:t.leaderId,username:t.leaderUsername,displayName:t.leaderName}),$},r=>{a.value=x(r),a.dataset.id=r.id});const i=e.querySelector("#addDeputyInput");O(i,e.querySelector("#addDeputyMenu"),()=>{const r=new Set([(a==null?void 0:a.dataset.id)||t.leaderId,...(t.deputies||[]).map($=>$.id)]);return c.filter($=>!r.has($.id))},r=>{i.value=x(r),i.dataset.id=r.id});const s=e.querySelector("#addMemberInput");O(s,e.querySelector("#addMemberMenu"),()=>f,r=>{s.value=x(r),s.dataset.id=r.id})}(T=e.querySelector("#saveGroupMeta"))==null||T.addEventListener("click",async()=>{var i;const a=((i=e.querySelector("#editLeaderInput"))==null?void 0:i.dataset.id)||"";if(!a){alert("请搜索并选择组长");return}try{await L(`/api/admin/groups/${t.id}`,{method:"PATCH",body:JSON.stringify({name:e.querySelector("#editName").value.trim(),leaderId:a})}),await C(),g()}catch(s){alert(s.message||"保存失败")}}),(M=e.querySelector("#addDeputyBtn"))==null||M.addEventListener("click",async()=>{var i;const a=((i=e.querySelector("#addDeputyInput"))==null?void 0:i.dataset.id)||"";if(!a){alert("请搜索并选择副组长");return}try{await L(`/api/admin/groups/${t.id}`,{method:"PATCH",body:JSON.stringify({addDeputyIds:[a]})}),await C(),g()}catch(s){alert(s.message||"添加失败")}}),e.querySelectorAll("[data-rm-dep]").forEach(a=>{a.onclick=async()=>{try{await L(`/api/admin/groups/${t.id}`,{method:"PATCH",body:JSON.stringify({removeDeputyIds:[a.dataset.rmDep]})}),await C(),g()}catch(i){alert(i.message||"移除失败")}}}),(P=e.querySelector("#addMembersBatch"))==null||P.addEventListener("click",async()=>{var y,w;const a=((y=e.querySelector("#addMemberInput"))==null?void 0:y.dataset.id)||"",i=new Map;t.leaderId&&i.set(t.leaderId,"已是组长");for(const S of t.deputies||[])i.set(S.id,"已是副组长");for(const S of t.members||[])i.set(S.id,"已在组内");const{ids:s,problems:r}=W(((w=e.querySelector("#batchMemberText"))==null?void 0:w.value)||"",c,i),$=[...new Set([...a&&!i.has(a)?[a]:[],...s])];if(a&&i.has(a)&&r.unshift({name:e.querySelector("#addMemberInput").value||"所选账号",error:i.get(a)}),!$.length){alert(r.length?r.map(S=>`${S.name}：${S.error}`).join(`
`):"请搜索或粘贴要加入的组员");return}try{await L(`/api/admin/groups/${t.id}`,{method:"PATCH",body:JSON.stringify({addMemberIds:$})}),r.length&&alert(`已加入 ${$.length} 人。
`+r.map(S=>`${S.name}：${S.error}`).join(`
`)),await C(),g()}catch(S){alert(S.message||"添加失败")}}),e.querySelectorAll("[data-rm]").forEach(a=>{a.onclick=async()=>{try{await L(`/api/admin/groups/${t.id}`,{method:"PATCH",body:JSON.stringify({removeMemberIds:[a.dataset.rm]})}),await C(),g()}catch(i){alert(i.message||"移除失败")}}})}function re(){const e=d.batchResult;if(!e)return"";const u=(e.results||[]).filter(c=>!c.ok).map(c=>`<div class="batch-fail">${o(c.name)}：${o(c.error)}</div>`).join(""),n=e.defaultPassword||Q;return`<p class="batch-result">已创建 ${e.created} 人，未创建 ${e.failed} 人。登录密码为 ${o(n)}。</p>${u}`}function g(){var u,n,c,f,h,m,p,b;const e=d.stats||{};Y.innerHTML=`
    <div class="shell">
      <div class="top">
        <div>
          <h1>恰恰 管理后台</h1>
          <div class="meta">不展示消息内容 · 仅元数据与审核</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="logout" style="color:#f6f1e7;border-color:rgba(246,241,231,.3)">退出</button>
      </div>
      <div class="tabs">
        <button class="tab ${d.tab==="dashboard"?"active":""}" data-tab="dashboard">概览</button>
        <button class="tab ${d.tab==="users"?"active":""}" data-tab="users">账号管理</button>
        <button class="tab ${d.tab==="groups"?"active":""}" data-tab="groups">分组</button>
        <button class="tab ${d.tab==="conversations"?"active":""}" data-tab="conversations">对话情况</button>
        <button class="tab ${d.tab==="calls"?"active":""}" data-tab="calls">语音情况</button>
      </div>
      <div class="panel" id="panel"></div>
    </div>`,document.getElementById("logout").onclick=()=>{d.token="",localStorage.removeItem(R),B()},document.querySelectorAll(".tab").forEach(v=>{v.onclick=()=>{d.tab=v.dataset.tab,g()}});const t=document.getElementById("panel");if(d.tab==="dashboard"&&(t.innerHTML=`
      <p class="note">统计为元数据汇总；聊天正文端到端加密，后台无法查看。</p>
      <div class="stats">
        <div class="stat"><div class="n">${e.usersTotal??0}</div><div class="l">账号总数</div></div>
        <div class="stat"><div class="n">${e.usersPending??0}</div><div class="l">待审核</div></div>
        <div class="stat"><div class="n">${e.usersApproved??0}</div><div class="l">已通过</div></div>
        <div class="stat"><div class="n">${e.usersRejected??0}</div><div class="l">已拒绝</div></div>
        <div class="stat"><div class="n">${e.conversations??0}</div><div class="l">对话对数</div></div>
        <div class="stat"><div class="n">${e.messagesTotal??0}</div><div class="l">消息条数（元数据）</div></div>
        <div class="stat"><div class="n">${e.messagesLast24h??0}</div><div class="l">近24h 消息</div></div>
        <div class="stat"><div class="n">${U(e.charsTotal)}</div><div class="l">累计字符数</div></div>
        <div class="stat"><div class="n">${U(e.charsLast24h)}</div><div class="l">近24h 字符数</div></div>
        <div class="stat"><div class="n">${e.callsTotal??0}</div><div class="l">通话次数</div></div>
        <div class="stat"><div class="n">${_(e.callDurationSecTotal)}</div><div class="l">累计通话时长</div></div>
        <div class="stat"><div class="n">${_(e.callDurationSecLast24h)}</div><div class="l">近24h 通话时长</div></div>
      </div>`),d.tab==="users"){const v=d.userFilter,q=[],I=[],N=new Set,k=new Set;for(const s of d.groups||[]){s.leaderId&&!N.has(s.leaderId)&&(N.add(s.leaderId),q.push({id:s.leaderId,label:s.leaderName||s.leaderUsername||s.leaderId}));for(const r of s.deputies||[])k.has(r.id)||(k.add(r.id),I.push({id:r.id,label:r.displayName||r.username||r.id}))}q.sort((s,r)=>s.label.localeCompare(r.label,"zh-CN")),I.sort((s,r)=>s.label.localeCompare(r.label,"zh-CN"));const D=d.editUserId?(d.users||[]).find(s=>s.id===d.editUserId&&!s.isSuperAdmin):null;d.editUserId&&!D&&(d.editUserId=null);const E=Z(d.users,v),l=E.map(s=>{const r=s.lastDevice,$=r?`${o(r.model||"未知")}${r.appVersion?` <span class="muted">· ${o(r.appVersion)}</span>`:""}${r.platform?` <span class="muted">· ${o(r.platform)}</span>`:""}`:"—",y={leader:"组长",deputy:"副组长",member:"组员",super:"超管"},w=s.isSuperAdmin?'<span class="badge badge-approved">超级管理员</span>':(s.groups||[]).length?(s.groups||[]).map(S=>`${o(S.name)} <span class="muted">(${y[S.role]||S.role})</span>`).join("、"):s.groupName?`${o(s.groupName)} <span class="muted">(${y[s.groupRole]||"—"})</span>`:'<span class="muted">未入组</span>';return`
      <tr>
        <td>${o(s.username)}</td>
        <td>${o(s.displayName)}</td>
        <td>${ee(s.status)}</td>
        <td>${w}</td>
        <td>${$}</td>
        <td>${j(s.lastLoginAt)}</td>
        <td>${j(s.createdAt)}</td>
        <td class="actions">
          ${s.isSuperAdmin?'<span class="muted">—</span>':`
          <button class="btn btn-sm btn-ok" data-act="edit" data-id="${s.id}">编辑</button>
          ${s.status!=="approved"?`<button class="btn btn-sm btn-ok" data-act="approve" data-id="${s.id}">通过</button>`:""}
          ${s.status!=="rejected"?`<button class="btn btn-sm btn-bad" data-act="reject" data-id="${s.id}">拒绝</button>`:""}
          <button class="btn btn-sm btn-ghost" data-act="delete" data-id="${s.id}">删除</button>`}
        </td>
      </tr>`}).join("");t.innerHTML=`
      <p class="note">已关闭自主注册。请在此添加账号；须至少入一组后才能聊天（可挂靠多组；超管除外）。</p>
      <div class="group-create">
        <h2 class="section-title" style="margin-top:0">添加账号</h2>
        <div class="form-row">
          <label>用户名 <input id="newUser" autocomplete="off" placeholder="登录名" /></label>
          <label>显示名 <input id="newDisplay" autocomplete="off" placeholder="可选" /></label>
          <label>密码 <input id="newPass" type="password" autocomplete="new-password" placeholder="至少 6 位" /></label>
          <button type="button" class="btn btn-sm btn-ok" id="createUser">创建</button>
        </div>
      </div>
      <div class="group-create">
        <h2 class="section-title" style="margin-top:0">批量添加</h2>
        <p class="note">每行一个姓名，也可用逗号或顿号分隔。姓名同时作为登录名和显示名。默认密码 ${o(Q)}。</p>
        <textarea id="batchNames" class="batch-names" placeholder="张三&#10;李四&#10;王五" autocomplete="off">${o(d.batchNames)}</textarea>
        <div class="form-row" style="margin-top:10px">
          <button type="button" class="btn btn-sm btn-ok" id="createUsersBatch">批量创建</button>
        </div>
        ${re()}
      </div>
      <div class="user-filters">
        <div class="form-row">
          <label>姓名
            <input id="filterName" type="search" placeholder="用户名 / 显示名" value="${o(v.name)}" />
          </label>
          <label>组别
            <select id="filterGroup">
              <option value="">全部组别</option>
              ${(d.groups||[]).map(s=>`<option value="${o(s.id)}" ${v.groupId===s.id?"selected":""}>${o(s.name)}</option>`).join("")}
            </select>
          </label>
          <label>组长
            <select id="filterLeader">
              <option value="">全部</option>
              <option value="__leaders__" ${v.leaderId==="__leaders__"?"selected":""}>只看组长</option>
              ${q.map(s=>`<option value="${o(s.id)}" ${v.leaderId===s.id?"selected":""}>${o(s.label)}</option>`).join("")}
            </select>
          </label>
          <label>副组长
            <select id="filterDeputy">
              <option value="">全部</option>
              <option value="__deputies__" ${v.deputyId==="__deputies__"?"selected":""}>只看副组长</option>
              ${I.map(s=>`<option value="${o(s.id)}" ${v.deputyId===s.id?"selected":""}>${o(s.label)}</option>`).join("")}
            </select>
          </label>
          <button type="button" class="btn btn-sm btn-ghost" id="clearUserFilter">清除筛选</button>
        </div>
        <p class="filter-meta">显示 ${E.length} / ${d.users.length} 人 · 排序：超管 → 组长 → 副组长 → 组员</p>
      </div>
      ${D?`
      <div class="group-edit" id="userEdit">
        <h2 class="section-title" style="margin-top:0">编辑账号</h2>
        <div class="form-row">
          <label>用户名 <input id="editUserName" autocomplete="off" value="${o(D.username)}" /></label>
          <label>显示名 <input id="editDisplay" autocomplete="off" value="${o(D.displayName)}" /></label>
          <label>新密码 <input id="editPass" type="password" autocomplete="new-password" placeholder="留空则不修改" /></label>
          <button type="button" class="btn btn-sm btn-ok" id="saveUser">保存</button>
          <button type="button" class="btn btn-sm btn-ghost" id="cancelUserEdit">取消</button>
        </div>
        <p class="note" style="margin-bottom:0">改密码后，该账号当前登录会断开，需用新密码重新进入。</p>
      </div>`:""}
      ${l?`<div class="table-wrap"><table>
        <thead><tr><th>用户名</th><th>显示名</th><th>状态</th><th>所属组</th><th>最近设备</th><th>最近登录</th><th>创建时间</th><th>操作</th></tr></thead>
        <tbody>${l}</tbody>
      </table></div>`:'<div class="empty">无匹配账号</div>'}`;const T=s=>{var y,w,S;const r=t.querySelector("#filterName"),$=r&&document.activeElement===r?{start:r.selectionStart,end:r.selectionEnd}:null;if(d.userFilter={name:(r==null?void 0:r.value)||"",groupId:((y=t.querySelector("#filterGroup"))==null?void 0:y.value)||"",leaderId:((w=t.querySelector("#filterLeader"))==null?void 0:w.value)||"",deputyId:((S=t.querySelector("#filterDeputy"))==null?void 0:S.value)||""},g(),s){const A=document.querySelector(s);if(A&&(A.focus(),$&&typeof A.setSelectionRange=="function"))try{A.setSelectionRange($.start,$.end)}catch{}}},M=t.querySelector("#filterName");let P=!1;const a=()=>{clearTimeout(T._t),T._t=setTimeout(()=>T("#filterName"),200)};M==null||M.addEventListener("compositionstart",()=>{P=!0,clearTimeout(T._t)}),M==null||M.addEventListener("compositionend",()=>{P=!1,a()}),M==null||M.addEventListener("input",s=>{P||s.isComposing||a()}),(u=t.querySelector("#filterGroup"))==null||u.addEventListener("change",()=>T()),(n=t.querySelector("#filterLeader"))==null||n.addEventListener("change",()=>T()),(c=t.querySelector("#filterDeputy"))==null||c.addEventListener("change",()=>T()),(f=t.querySelector("#clearUserFilter"))==null||f.addEventListener("click",()=>{d.userFilter={name:"",groupId:"",leaderId:"",deputyId:""},g()});const i=t.querySelector("#batchNames");i==null||i.addEventListener("input",()=>{d.batchNames=i.value}),(h=t.querySelector("#createUsersBatch"))==null||h.addEventListener("click",async()=>{const s=(i==null?void 0:i.value)||"";if(d.batchNames=s,!s.trim()){alert("请输入姓名");return}try{const r=await L("/api/admin/users/batch",{method:"POST",body:JSON.stringify({text:s})});d.batchResult=r,d.batchNames=(r.results||[]).filter($=>!$.ok).map($=>$.name).join(`
`),await C(),g()}catch(r){alert(r.message||"创建失败")}}),(m=t.querySelector("#createUser"))==null||m.addEventListener("click",async()=>{try{await L("/api/admin/users",{method:"POST",body:JSON.stringify({username:t.querySelector("#newUser").value.trim(),displayName:t.querySelector("#newDisplay").value.trim(),password:t.querySelector("#newPass").value})}),await C(),g()}catch(s){alert(s.message||"创建失败")}}),(p=t.querySelector("#cancelUserEdit"))==null||p.addEventListener("click",()=>{d.editUserId=null,g()}),(b=t.querySelector("#saveUser"))==null||b.addEventListener("click",async()=>{if(D)try{await L(`/api/admin/users/${D.id}`,{method:"PATCH",body:JSON.stringify({username:t.querySelector("#editUserName").value.trim(),displayName:t.querySelector("#editDisplay").value.trim(),password:t.querySelector("#editPass").value})}),d.editUserId=null,await C(),g()}catch(s){alert(s.message||"保存失败")}}),t.querySelectorAll("[data-act]").forEach(s=>{s.onclick=async()=>{var S;const r=s.dataset.act,$=s.dataset.id;if(r==="edit"){d.editUserId=$,g(),(S=document.getElementById("userEdit"))==null||S.scrollIntoView({block:"nearest"});return}const y=d.users.find(A=>A.id===$),w=(y==null?void 0:y.displayName)||(y==null?void 0:y.username)||"该账号";if(!(r==="reject"&&!await G({title:"拒绝账号",message:`确定拒绝「${w}」吗？`,detail:"拒绝后对方将无法登录恰恰；可稍后改为通过，或删除账号。",confirmText:"确认拒绝",cancelText:"取消",danger:!0}))&&!(r==="delete"&&!await G({title:"删除账号",message:`确定删除「${w}」吗？`,detail:"账号与相关会话数据将移除，此操作不可恢复。",confirmText:"确认删除",cancelText:"取消",danger:!0})))try{await L(`/api/admin/users/${$}/${r}`,{method:"POST"}),r==="delete"&&d.editUserId===$&&(d.editUserId=null),await C(),g()}catch(A){alert(A.message||"操作失败")}}})}if(d.tab==="groups"&&ie(t),d.tab==="conversations"){const v=d.convData.summary||{},q=d.convData.conversations||[],I=d.convData.byUser||[],N=d.convData.byPeer||[],k=q.map(l=>`
      <tr>
        <td>${o(l.aName)} ↔ ${o(l.bName)}</td>
        <td>${l.messageCount}</td>
        <td class="dur">${U(l.charCount)}</td>
        <td>${j(l.firstAt)}</td>
        <td>${j(l.lastAt)}</td>
      </tr>`).join(""),D=I.map(l=>`
      <tr>
        <td>${o(l.name)}</td>
        <td>${o(l.username)}</td>
        <td>${l.messageCount}</td>
        <td>${l.sentCount}</td>
        <td>${l.receivedCount}</td>
        <td class="dur">${U(l.charCount)}</td>
        <td class="dur">${U(l.sentCharCount)}</td>
      </tr>`).join(""),E=N.map(l=>`
      <tr>
        <td>${o(l.name)} <span class="muted">(${o(l.username)})</span></td>
        <td>${o(l.peerName)} <span class="muted">(${o(l.peerUsername)})</span></td>
        <td>${l.messageCount}</td>
        <td>${l.sentCount}</td>
        <td>${l.receivedCount}</td>
        <td class="dur">${U(l.charCount)}</td>
        <td class="dur">${U(l.sentCharCount)}</td>
      </tr>`).join("");t.innerHTML=`
      <p class="note">仅元数据：条数与字符数（客户端上报长度，不含正文）。旧消息无字符数记为 0。</p>
      ${K()}
      <div class="stats stats-compact">
        <div class="stat"><div class="n">${v.conversationsTotal??0}</div><div class="l">周期内对话对数</div></div>
        <div class="stat"><div class="n">${v.messagesTotal??0}</div><div class="l">消息条数</div></div>
        <div class="stat"><div class="n">${U(v.charsTotal)}</div><div class="l">周期字符总数</div></div>
        <div class="stat"><div class="n">${v.usersActive??0}</div><div class="l">活跃账号数</div></div>
      </div>
      <h2 class="section-title">对话对数</h2>
      ${k?`<table>
        <thead><tr><th>对话双方</th><th>消息条数</th><th>字符数</th><th>首次</th><th>最近</th></tr></thead>
        <tbody>${k}</tbody>
      </table>`:'<div class="empty">该周期暂无对话</div>'}
      <h2 class="section-title">账号累计对话</h2>
      ${D?`<table>
        <thead><tr><th>显示名</th><th>用户名</th><th>消息数</th><th>发送</th><th>接收</th><th>字符合计</th><th>发送字符</th></tr></thead>
        <tbody>${D}</tbody>
      </table>`:'<div class="empty">该周期暂无账号对话</div>'}
      <h2 class="section-title">账号对账号对话</h2>
      <p class="note">每个账号与其余各账号在选定周期内的消息与字符（双向各计一行）。</p>
      ${E?`<table>
        <thead><tr><th>账号</th><th>对方</th><th>消息数</th><th>发送</th><th>接收</th><th>字符合计</th><th>发送字符</th></tr></thead>
        <tbody>${E}</tbody>
      </table>`:'<div class="empty">该周期暂无账号对账号统计</div>'}`,z(t,async()=>{try{await C(),g()}catch(l){alert(l.message||"加载失败")}})}if(d.tab==="calls"){const v=d.callData.summary||{},q=d.callData.sessions||[],I=d.callData.byUser||[],N=d.callData.byPeer||[],k=q.map(l=>`
      <tr>
        <td>${o(l.aName)}</td>
        <td>${o(l.bName)}</td>
        <td>${te(l.status)}</td>
        <td class="dur">${_(l.durationSec)}</td>
        <td>${j(l.offeredAt)}</td>
        <td>${j(l.answeredAt)}</td>
        <td>${j(l.endedAt)}</td>
      </tr>`).join(""),D=I.map(l=>`
      <tr>
        <td>${o(l.name)}</td>
        <td>${o(l.username)}</td>
        <td>${l.callCount}</td>
        <td>${l.answeredCount}</td>
        <td class="dur">${_(l.totalDurationSec)}</td>
      </tr>`).join(""),E=N.map(l=>`
      <tr>
        <td>${o(l.name)} <span class="muted">(${o(l.username)})</span></td>
        <td>${o(l.peerName)} <span class="muted">(${o(l.peerUsername)})</span></td>
        <td>${l.callCount}</td>
        <td>${l.answeredCount}</td>
        <td class="dur">${_(l.totalDurationSec)}</td>
      </tr>`).join("");t.innerHTML=`
      <p class="note">按「接听→挂断」计算通话时长；未接通 / 拒接记为 0。无音频内容。</p>
      ${K()}
      <div class="stats stats-compact">
        <div class="stat"><div class="n">${v.callsTotal??0}</div><div class="l">周期内通话次数</div></div>
        <div class="stat"><div class="n">${v.answeredTotal??0}</div><div class="l">接通次数</div></div>
        <div class="stat"><div class="n">${_(v.totalDurationSec)}</div><div class="l">周期累计时长</div></div>
      </div>
      <h2 class="section-title">每次通话</h2>
      ${k?`<table>
        <thead><tr><th>发起方</th><th>对方</th><th>状态</th><th>时长</th><th>发起</th><th>接听</th><th>结束</th></tr></thead>
        <tbody>${k}</tbody>
      </table>`:'<div class="empty">该周期暂无通话</div>'}
      <h2 class="section-title">账号累计通话时长</h2>
      ${D?`<table>
        <thead><tr><th>显示名</th><th>用户名</th><th>参与次数</th><th>接通次数</th><th>累计时长</th></tr></thead>
        <tbody>${D}</tbody>
      </table>`:'<div class="empty">该周期暂无账号通话</div>'}
      <h2 class="section-title">账号对账号通话时长</h2>
      <p class="note">每个账号与其余各账号在选定周期内的通话总时长（双向各计一行，便于按账号查看）。</p>
      ${E?`<table>
        <thead><tr><th>账号</th><th>对方</th><th>参与次数</th><th>接通次数</th><th>累计时长</th></tr></thead>
        <tbody>${E}</tbody>
      </table>`:'<div class="empty">该周期暂无账号对账号统计</div>'}`,z(t,async()=>{try{await C(),g()}catch(l){alert(l.message||"加载失败")}})}}function o(e){return String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function G({title:e="请确认",message:t="",detail:u="",confirmText:n="确定",cancelText:c="取消",danger:f=!1}={}){return new Promise(h=>{var v,q;(v=document.getElementById("adminConfirmModal"))==null||v.remove();const m=document.createElement("div");m.id="adminConfirmModal",m.className="confirm-overlay",m.setAttribute("role","dialog"),m.setAttribute("aria-modal","true"),m.innerHTML=`
      <div class="confirm-dialog">
        <h3 class="confirm-title">${o(e)}</h3>
        <p class="confirm-message">${o(t)}</p>
        ${u?`<p class="confirm-detail">${o(u)}</p>`:""}
        <div class="confirm-actions">
          <button type="button" class="btn btn-ghost" data-act="cancel">${o(c)}</button>
          <button type="button" class="btn ${f?"btn-bad":"btn-ok"}" data-act="ok">${o(n)}</button>
        </div>
      </div>`;const p=I=>{m.remove(),document.removeEventListener("keydown",b),h(I)},b=I=>{I.key==="Escape"&&p(!1)};m.addEventListener("click",I=>{I.target===m&&p(!1)}),m.querySelector('[data-act="cancel"]').onclick=()=>p(!1),m.querySelector('[data-act="ok"]').onclick=()=>p(!0),document.addEventListener("keydown",b),document.body.appendChild(m),(q=m.querySelector('[data-act="cancel"]'))==null||q.focus()})}async function ne(){if(!d.token){B();return}try{await C(),g()}catch{d.token="",localStorage.removeItem(R),B()}}ne();
