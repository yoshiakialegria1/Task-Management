const STORAGE_KEY = "taskflow_tasks_v1";
const isNativeApp = !!window.Capacitor?.isNativePlatform?.();
let tasks = loadTasks();
let currentMonth = new Date();
let selectedDate = dateKey(new Date());

const $ = id => document.getElementById(id);
const views = ["dashboard", "tasks", "calendar"];

function loadTasks() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
function saveTasks() { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); syncNotifications(true); }
function dateKey(date) {
  const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,"0"), d = String(date.getDate()).padStart(2,"0");
  return `${y}-${m}-${d}`;
}
function parseDate(key) { const [y,m,d] = key.split("-").map(Number); return new Date(y,m-1,d); }
function prettyDate(key) { return parseDate(key).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}); }
function escapeHTML(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function statusClass(status) { return status.toLowerCase().replace(/\s+/g,"-"); }

// Deadline notifications: flag unfinished tasks that are overdue or due within DUE_SOON_DAYS.
const DUE_SOON_DAYS = 2;
let dismissedAlertKey = "";
function daysUntil(key) {
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseDate(key) - today) / 86400000);
}
function dueInfo(task) {
  if (task.status === "Completed") return null;
  const days = daysUntil(task.deadline);
  if (days < 0) return {label: `Overdue by ${-days} day${days === -1 ? "" : "s"}`, urgent: true};
  if (days === 0) return {label: "Due today", urgent: true};
  if (days === 1) return {label: "Due tomorrow", urgent: false};
  if (days <= DUE_SOON_DAYS) return {label: `Due in ${days} days`, urgent: false};
  return null;
}
function dueTag(task) {
  const info = dueInfo(task);
  return info ? `<span class="due-tag ${info.urgent ? "due-urgent" : ""}">${info.label}</span>` : "";
}
function renderDeadlineAlert() {
  const due = tasks.filter(dueInfo).sort((a,b)=>a.deadline.localeCompare(b.deadline));
  const key = due.map(t => t.id + t.deadline).join("|");
  const box = $("deadlineAlert");
  if (!due.length || key === dismissedAlertKey) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  box.dataset.key = key;
  box.innerHTML = `<span class="alert-icon">!</span><div class="alert-body"><strong>${due.length} task${due.length===1?" has a deadline":"s have deadlines"} that need${due.length===1?"s":""} attention</strong><ul>${due.map(t=>`<li>${dueTag(t)}<b>${escapeHTML(t.title)}</b><span class="alert-date">${prettyDate(t.deadline)}</span></li>`).join("")}</ul></div><button type="button" class="close-btn" data-action="dismiss-alert" title="Dismiss" aria-label="Dismiss notification">×</button>`;
  box.classList.remove("hidden");
}

function showView(view) {
  views.forEach(v => $(v+"View").classList.toggle("hidden",v!==view));
  document.querySelectorAll(".nav-item").forEach(btn => btn.classList.toggle("active",btn.dataset.view===view));
  $("pageTitle").textContent = view==="dashboard"?"Dashboard":view==="tasks"?"All Tasks":"Calendar";
}
document.querySelectorAll(".nav-item").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.view)));
document.querySelectorAll("[data-go]").forEach(btn=>btn.addEventListener("click",()=>showView(btn.dataset.go)));
$("todayLabel").textContent = new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});

function openTaskDialog(task=null, presetDate=null) {
  $("taskForm").reset();
  $("taskId").value = task?.id || "";
  $("dialogTitle").textContent = task ? "Edit task" : "Create a task";
  $("taskTitle").value = task?.title || "";
  $("taskDescription").value = task?.description || "";
  $("taskDeadline").value = task?.deadline || presetDate || dateKey(new Date());
  $("taskStatus").value = task?.status || "Pending";
  $("taskRepeat").value = REPEAT_LABELS[task?.repeat] ? task.repeat : "none";
  $("taskDialog").showModal();
  $("taskTitle").focus();
}
$("addTaskTop").addEventListener("click",()=>openTaskDialog());
$("closeDialog").addEventListener("click",()=>$("taskDialog").close());
$("cancelDialog").addEventListener("click",()=>$("taskDialog").close());
$("taskForm").addEventListener("submit",e=>{
  e.preventDefault();
  const id=$("taskId").value;
  const task={id:id||crypto.randomUUID(),title:$("taskTitle").value.trim(),description:$("taskDescription").value.trim(),deadline:$("taskDeadline").value,status:$("taskStatus").value,repeat:$("taskRepeat").value};
  if(!task.title||!task.deadline)return;
  if(id) tasks=tasks.flatMap(t=>t.id===id?withNextOccurrence(t,task):[t]); else tasks.push(...withNextOccurrence(null,task));
  saveTasks(); $("taskDialog").close(); renderAll();
});

// Repeating tasks: completing one creates the next occurrence.
const REPEAT_LABELS={daily:"Repeats daily",weekly:"Repeats weekly",monthly:"Repeats monthly"};
function nextDeadline(key,repeat) {
  const today=dateKey(new Date());
  let d=parseDate(key);
  do {
    if(repeat==="daily")d.setDate(d.getDate()+1);
    else if(repeat==="weekly")d.setDate(d.getDate()+7);
    else { // monthly: keep the day of month, clamped to the month's length (Jan 31 -> Feb 28)
      const day=parseDate(key).getDate(),first=new Date(d.getFullYear(),d.getMonth()+1,1);
      d=new Date(first.getFullYear(),first.getMonth(),Math.min(day,new Date(first.getFullYear(),first.getMonth()+1,0).getDate()));
    }
  } while(dateKey(d)<today);
  return dateKey(d);
}
// Call with the task as it was before the change and as it is after. Returns the tasks to store in its place.
function withNextOccurrence(before,after) {
  const repeats=REPEAT_LABELS[after.repeat];
  if(!repeats||after.status!=="Completed"||before?.status==="Completed")return [after];
  return [{...after,repeat:"none"},{...after,id:crypto.randomUUID(),status:"Pending",deadline:nextDeadline(after.deadline,after.repeat)}];
}
function repeatTag(task){return REPEAT_LABELS[task.repeat]?`<span class="repeat-tag" title="${REPEAT_LABELS[task.repeat]}">↻ ${REPEAT_LABELS[task.repeat]}</span>`:"";}
function setStatus(id,status) {
  tasks=tasks.flatMap(t=>t.id===id?withNextOccurrence(t,{...t,status}):[t]);saveTasks();renderAll();
}
function deleteTask(id) {
  const task=tasks.find(t=>t.id===id);
  if(task&&confirm(`Delete "${task.title}"?`))removeTasks([task],`Deleted "${task.title}"`);
}
// Removes tasks and offers a short-lived Undo, so an accidental delete can be reversed.
let undoSnapshot=null,toastTimer=null;
function removeTasks(list,message) {
  const ids=new Set(list.map(t=>t.id));
  undoSnapshot=tasks.slice();
  tasks=tasks.filter(t=>!ids.has(t.id));saveTasks();renderAll();
  $("toastText").textContent=message;$("toast").classList.remove("hidden");
  clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,7000);
}
function hideToast(){$("toast").classList.add("hidden");undoSnapshot=null;}
$("toastUndo").addEventListener("click",()=>{
  if(undoSnapshot){tasks=undoSnapshot;saveTasks();renderAll();}
  clearTimeout(toastTimer);hideToast();
});
$("clearCompleted").addEventListener("click",()=>{
  const done=tasks.filter(t=>t.status==="Completed");
  if(done.length&&confirm(`Delete ${done.length} completed task${done.length===1?"":"s"}?`))removeTasks(done,`Deleted ${done.length} completed task${done.length===1?"":"s"}`);
});
document.querySelectorAll("[data-quick-date]").forEach(btn=>btn.addEventListener("click",()=>{
  const d=new Date();d.setDate(d.getDate()+Number(btn.dataset.quickDate));$("taskDeadline").value=dateKey(d);
}));
const STATUS_ORDER={"In Progress":0,"Pending":1,"Completed":2};
const SORTERS={
  soonest:(a,b)=>a.deadline.localeCompare(b.deadline),
  latest:(a,b)=>b.deadline.localeCompare(a.deadline),
  title:(a,b)=>a.title.localeCompare(b.title),
  status:(a,b)=>STATUS_ORDER[a.status]-STATUS_ORDER[b.status]||a.deadline.localeCompare(b.deadline)
};
function taskRow(task,withActions=false) {
  return `<div class="task-row">
    <button class="task-check ${task.status==="Completed"?"done":""}" data-action="complete" data-id="${task.id}" title="Mark completed">${task.status==="Completed"?"✓":""}</button>
    <button type="button" class="task-info" data-action="edit" data-id="${task.id}" title="Edit task"><strong>${escapeHTML(task.title)}</strong><small>${prettyDate(task.deadline)}${task.repeat&&REPEAT_LABELS[task.repeat]?" · ↻ "+REPEAT_LABELS[task.repeat]:""}${task.description?" · "+escapeHTML(task.description):""}</small></button>
    ${dueTag(task)}
    ${withActions?`<span class="status status-${statusClass(task.status)}">${task.status}</span>`:""}
  </div>`;
}
function renderDashboard() {
  const total=tasks.length,completed=tasks.filter(t=>t.status==="Completed").length,pending=tasks.filter(t=>t.status==="Pending").length,progress=tasks.filter(t=>t.status==="In Progress").length;
  $("totalCount").textContent=total;$("pendingCount").textContent=pending;$("progressCount").textContent=progress;$("completedCount").textContent=completed;
  $("legendCompleted").textContent=completed;$("legendPending").textContent=pending;$("legendProgress").textContent=progress;
  const percent=total?Math.round(completed/total*100):0;$("completionPercent").textContent=percent+"%";
  $("progressRing").style.background=`conic-gradient(var(--green) ${percent*3.6}deg,#e5e5e5 0deg)`;
  const upcoming=tasks.filter(t=>t.status!=="Completed").sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,5);
  $("upcomingList").innerHTML=upcoming.length?upcoming.map(t=>taskRow(t)).join(""):`<div class="empty-state">No upcoming tasks. Enjoy the breathing room!</div>`;
}
function renderTasks() {
  const q=$("searchInput").value.toLowerCase(),status=$("statusFilter").value;
  const filtered=tasks.filter(t=>(t.title.toLowerCase().includes(q)||(t.description||"").toLowerCase().includes(q))&&(status==="all"||(status==="attention"?!!dueInfo(t):t.status===status))).sort(SORTERS[$("sortBy").value]);
  const doneCount=tasks.filter(t=>t.status==="Completed").length;
  $("clearCompleted").classList.toggle("hidden",doneCount===0);$("clearCompleted").textContent=`Clear completed (${doneCount})`;
  $("taskResultCount").textContent=`${filtered.length} task${filtered.length===1?"":"s"}`;
  $("emptyTasks").classList.toggle("hidden",filtered.length>0);
  $("taskTable").innerHTML=filtered.map(t=>`<tr><td>${escapeHTML(t.title)}${t.description?`<div style="font-weight:400;color:#999;font-size:11px;margin-top:4px">${escapeHTML(t.description)}</div>`:""}</td><td>${prettyDate(t.deadline)}${dueTag(t)}${repeatTag(t)}</td><td><select class="inline-status status-${statusClass(t.status)}" data-action="status" data-id="${t.id}" aria-label="Change status"><option ${t.status==="Pending"?"selected":""}>Pending</option><option ${t.status==="In Progress"?"selected":""}>In Progress</option><option ${t.status==="Completed"?"selected":""}>Completed</option></select></td><td><div class="table-actions"><button class="icon-btn" data-action="edit" data-id="${t.id}" title="Edit">✎</button><button class="icon-btn delete-btn" data-action="delete" data-id="${t.id}" title="Delete" aria-label="Delete task">×</button></div></td></tr>`).join("");
}
["searchInput","statusFilter","sortBy"].forEach(id=>$(id).addEventListener(id==="searchInput"?"input":"change",renderTasks));

function renderCalendar() {
  const year=currentMonth.getFullYear(),month=currentMonth.getMonth();
  $("monthLabel").textContent=currentMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const first=new Date(year,month,1),start=new Date(year,month,1-first.getDay());
  const today=dateKey(new Date());
  let html="";
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const key=dateKey(d);
    const dayTasks=tasks.filter(t=>t.deadline===key);
    html+=`<div class="day-cell ${d.getMonth()!==month?"other-month":""} ${key===today?"today":""} ${key===selectedDate?"selected":""}" data-date="${key}"><div class="day-number">${d.getDate()}</div>${dayTasks.slice(0,2).map(t=>`<span class="calendar-task ${t.status==="Completed"?"completed-event":dueInfo(t)?"urgent-event":""}" title="${escapeHTML(t.title)}">${escapeHTML(t.title)}</span>`).join("")}${dayTasks.length>2?`<span class="calendar-task">+${dayTasks.length-2} more</span>`:""}</div>`;
  }
  $("calendarDays").innerHTML=html;
  const selected=parseDate(selectedDate);
  $("selectedDateTitle").textContent=selected.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
  const dayTasks=tasks.filter(t=>t.deadline===selectedDate).sort((a,b)=>a.title.localeCompare(b.title));
  $("selectedDayTasks").innerHTML=dayTasks.length?dayTasks.map(t=>taskRow(t,true)).join(""):`<div class="empty-state">No tasks due on this date.</div>`;
}
$("prevMonth").addEventListener("click",()=>{currentMonth.setMonth(currentMonth.getMonth()-1);renderCalendar();});
$("nextMonth").addEventListener("click",()=>{currentMonth.setMonth(currentMonth.getMonth()+1);renderCalendar();});
$("todayMonth").addEventListener("click",()=>{currentMonth=new Date();selectedDate=dateKey(new Date());renderCalendar();});
$("addForDate").addEventListener("click",()=>openTaskDialog(null,selectedDate));

document.addEventListener("click",e=>{
  const day=e.target.closest(".day-cell");
  if(day){selectedDate=day.dataset.date;currentMonth=parseDate(selectedDate);renderCalendar();return;}
  const btn=e.target.closest("[data-action]");
  if(!btn)return;
  const {action,id}=btn.dataset;
  if(action==="dismiss-alert"){dismissedAlertKey=$("deadlineAlert").dataset.key;renderDeadlineAlert();return;}
  if(action==="complete")setStatus(id,tasks.find(t=>t.id===id)?.status==="Completed"?"Pending":"Completed");
  if(action==="edit")openTaskDialog(tasks.find(t=>t.id===id));
  if(action==="delete")deleteTask(id);
});
document.addEventListener("change",e=>{
  if(e.target.matches('[data-action="status"]'))setStatus(e.target.dataset.id,e.target.value);
});
function renderAll(){renderDeadlineAlert();renderDashboard();renderTasks();renderCalendar();}
renderAll();

// Phone notifications (Android app only). The installed app schedules reminders on the phone itself,
// so they arrive even when the app is closed. In a browser this does nothing.
const REMINDER_HOUR_KEY = "taskflow_reminder_hour";
function reminderHour() { // hour of the day (0-23) reminders arrive; 9:00 in the morning unless changed
  const hour = Number(localStorage.getItem(REMINDER_HOUR_KEY));
  return localStorage.getItem(REMINDER_HOUR_KEY) !== null && hour >= 0 && hour <= 23 ? hour : 9;
}
const REMINDERS = [[-1, "is due tomorrow"], [0, "is due today"], [1, "is overdue"]]; // [days from deadline, message]
function notificationId(taskId, slot) {
  let hash = 0;
  for (const ch of `${taskId}:${slot}`) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(hash) % 2000000000 + 1;
}
function buildReminders(list, now = Date.now()) {
  const reminders = [];
  for (const task of list) {
    if (task.status === "Completed" || !task.deadline) continue;
    for (const [offset, message] of REMINDERS) {
      const at = parseDate(task.deadline);
      at.setDate(at.getDate() + offset);
      at.setHours(reminderHour(), 0, 0, 0);
      if (at.getTime() > now) reminders.push({id: notificationId(task.id, offset), title: "TaskFlow", body: `"${task.title}" ${message}`, schedule: {at, allowWhileIdle: true}});
    }
  }
  return reminders.sort((a, b) => a.schedule.at - b.schedule.at).slice(0, 150);
}
async function syncNotifications(askPermission = false) {
  const plugin = isNativeApp && window.Capacitor.Plugins.LocalNotifications;
  if (!plugin) return;
  try {
    let permission = await plugin.checkPermissions();
    if (permission.display !== "granted" && askPermission) permission = await plugin.requestPermissions();
    if (permission.display !== "granted") return;
    const pending = await plugin.getPending();
    if (pending.notifications.length) await plugin.cancel({notifications: pending.notifications.map(n => ({id: n.id}))});
    const reminders = buildReminders(tasks);
    if (reminders.length) await plugin.schedule({notifications: reminders});
  } catch (error) { console.warn("Could not schedule reminders", error); }
}
syncNotifications(true);
if (isNativeApp) { // the reminder time only matters in the installed Android app
  const select = $("reminderHour");
  for (let hour = 5; hour <= 22; hour++) select.add(new Option(new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"}), hour));
  select.value = reminderHour();
  select.addEventListener("change", () => { localStorage.setItem(REMINDER_HOUR_KEY, select.value); syncNotifications(true); });
  $("reminderSetting").classList.remove("hidden");
}

// Offline support: only available when served over http(s), not when opened as a local file.
if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !isNativeApp) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
