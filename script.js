const STORAGE_KEY = "taskflow_tasks_v1";
let tasks = loadTasks();
let currentMonth = new Date();
let selectedDate = dateKey(new Date());

const $ = id => document.getElementById(id);
const views = ["dashboard", "tasks", "calendar"];

function loadTasks() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch { return []; }
}
function saveTasks() { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
function dateKey(date) {
  const y = date.getFullYear(), m = String(date.getMonth()+1).padStart(2,"0"), d = String(date.getDate()).padStart(2,"0");
  return `${y}-${m}-${d}`;
}
function parseDate(key) { const [y,m,d] = key.split("-").map(Number); return new Date(y,m-1,d); }
function prettyDate(key) { return parseDate(key).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}); }
function escapeHTML(value="") { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function statusClass(status) { return status.toLowerCase().replace(/\s+/g,"-"); }
function priorityClass(priority) { return priority.toLowerCase(); }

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
  $("taskPriority").value = task?.priority || "Medium";
  $("taskStatus").value = task?.status || "Pending";
  $("taskDialog").showModal();
  $("taskTitle").focus();
}
$("addTaskTop").addEventListener("click",()=>openTaskDialog());
$("closeDialog").addEventListener("click",()=>$("taskDialog").close());
$("cancelDialog").addEventListener("click",()=>$("taskDialog").close());
$("taskForm").addEventListener("submit",e=>{
  e.preventDefault();
  const id=$("taskId").value;
  const task={id:id||crypto.randomUUID(),title:$("taskTitle").value.trim(),description:$("taskDescription").value.trim(),deadline:$("taskDeadline").value,priority:$("taskPriority").value,status:$("taskStatus").value};
  if(!task.title||!task.deadline)return;
  if(id) tasks=tasks.map(t=>t.id===id?task:t); else tasks.push(task);
  saveTasks(); $("taskDialog").close(); renderAll();
});

function setStatus(id,status) {
  tasks=tasks.map(t=>t.id===id?{...t,status}:t);saveTasks();renderAll();
}
function deleteTask(id) {
  const task=tasks.find(t=>t.id===id);
  if(task&&confirm(`Delete "${task.title}"?`)){tasks=tasks.filter(t=>t.id!==id);saveTasks();renderAll();}
}
function taskRow(task,withActions=false) {
  return `<div class="task-row">
    <button class="task-check ${task.status==="Completed"?"done":""}" data-action="complete" data-id="${task.id}" title="Mark completed">${task.status==="Completed"?"✓":""}</button>
    <div class="task-info"><strong>${escapeHTML(task.title)}</strong><small>${prettyDate(task.deadline)}${task.description?" · "+escapeHTML(task.description):""}</small></div>
    <span class="tag priority-${priorityClass(task.priority)}">${task.priority}</span>
    ${withActions?`<span class="status status-${statusClass(task.status)}">${task.status}</span>`:""}
  </div>`;
}
function renderDashboard() {
  const total=tasks.length,completed=tasks.filter(t=>t.status==="Completed").length,pending=tasks.filter(t=>t.status==="Pending").length,progress=tasks.filter(t=>t.status==="In Progress").length;
  $("totalCount").textContent=total;$("pendingCount").textContent=pending;$("progressCount").textContent=progress;$("completedCount").textContent=completed;
  $("legendCompleted").textContent=completed;$("legendPending").textContent=pending;$("legendProgress").textContent=progress;
  const percent=total?Math.round(completed/total*100):0;$("completionPercent").textContent=percent+"%";
  $("progressRing").style.background=`conic-gradient(var(--green) ${percent*3.6}deg,#eeedf4 0deg)`;
  const upcoming=tasks.filter(t=>t.status!=="Completed").sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,5);
  $("upcomingList").innerHTML=upcoming.length?upcoming.map(t=>taskRow(t)).join(""):`<div class="empty-state">No upcoming tasks. Enjoy the breathing room!</div>`;
}
function renderTasks() {
  const q=$("searchInput").value.toLowerCase(),status=$("statusFilter").value,priority=$("priorityFilter").value;
  const filtered=tasks.filter(t=>(t.title.toLowerCase().includes(q)||t.description.toLowerCase().includes(q))&&(status==="all"||t.status===status)&&(priority==="all"||t.priority===priority)).sort((a,b)=>a.deadline.localeCompare(b.deadline));
  $("taskResultCount").textContent=`${filtered.length} task${filtered.length===1?"":"s"}`;
  $("emptyTasks").classList.toggle("hidden",filtered.length>0);
  $("taskTable").innerHTML=filtered.map(t=>`<tr><td>${escapeHTML(t.title)}${t.description?`<div style="font-weight:400;color:#999;font-size:11px;margin-top:4px">${escapeHTML(t.description)}</div>`:""}</td><td><span class="tag priority-${priorityClass(t.priority)}">${t.priority}</span></td><td>${prettyDate(t.deadline)}</td><td><select class="inline-status status-${statusClass(t.status)}" data-action="status" data-id="${t.id}" aria-label="Change status"><option ${t.status==="Pending"?"selected":""}>Pending</option><option ${t.status==="In Progress"?"selected":""}>In Progress</option><option ${t.status==="Completed"?"selected":""}>Completed</option></select></td><td><div class="table-actions"><button class="icon-btn" data-action="edit" data-id="${t.id}" title="Edit">✎</button><button class="icon-btn" data-action="delete" data-id="${t.id}" title="Delete">×</button></div></td></tr>`).join("");
}
["searchInput","statusFilter","priorityFilter"].forEach(id=>$(id).addEventListener(id==="searchInput"?"input":"change",renderTasks));

function renderCalendar() {
  const year=currentMonth.getFullYear(),month=currentMonth.getMonth();
  $("monthLabel").textContent=currentMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});
  const first=new Date(year,month,1),start=new Date(year,month,1-first.getDay());
  const today=dateKey(new Date());
  let html="";
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const key=dateKey(d);
    const dayTasks=tasks.filter(t=>t.deadline===key);
    html+=`<div class="day-cell ${d.getMonth()!==month?"other-month":""} ${key===today?"today":""} ${key===selectedDate?"selected":""}" data-date="${key}"><div class="day-number">${d.getDate()}</div>${dayTasks.slice(0,2).map(t=>`<span class="calendar-task ${t.status==="Completed"?"completed-event":""}" title="${escapeHTML(t.title)}">${escapeHTML(t.title)}</span>`).join("")}${dayTasks.length>2?`<span class="calendar-task">+${dayTasks.length-2} more</span>`:""}</div>`;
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
  if(action==="complete")setStatus(id,tasks.find(t=>t.id===id)?.status==="Completed"?"Pending":"Completed");
  if(action==="edit")openTaskDialog(tasks.find(t=>t.id===id));
  if(action==="delete")deleteTask(id);
});
document.addEventListener("change",e=>{
  if(e.target.matches('[data-action="status"]'))setStatus(e.target.dataset.id,e.target.value);
});
function renderAll(){renderDashboard();renderTasks();renderCalendar();}
renderAll();
