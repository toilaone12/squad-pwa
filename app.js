const DB_NAME = "squad_manager_db";
const DB_VERSION = 3; // Tăng version để áp dụng schema thanh_vien gọn (id, ten_thanh_vien, chuc_vu)
const STORES = [
  "thanh_vien",
  "cap_tham_gia_lam_viec",
  "cong_viec",
  "phan_viec",
  "thoi_gian_truc",
  "cap_truc_gac",
  "phan_truc_gac",
  "thoi_gian_nghi",
  "cap_truc_le",
  "phan_nghi_le",
  "meta"
];

const DEFAULT_MEMBERS = [
  { ten_thanh_vien: "Hoàng Văn Toản", chuc_vu: "Tiểu đội trưởng" },
  { ten_thanh_vien: "Nguyễn Vũ Duy", chuc_vu: "Tiểu đội phó" },
  { ten_thanh_vien: "Quách Văn An", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Cường", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phạm Văn Tùng", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nguyễn Đức Duy", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Phan Thanh Tình", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Võ Huệ Phước", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Nghiêm Văn Minh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Lê Tất Thịnh", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Kiều Đặng Bảo Sơn", chuc_vu: "Học viên" },
  { ten_thanh_vien: "Bùi Minh Quang", chuc_vu: "Học viên" }
];

let db;

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      STORES.forEach((name) => {
        if (d.objectStoreNames.contains(name)) {
          d.deleteObjectStore(name);
        }
        d.createObjectStore(name, { keyPath: "id", autoIncrement: true });
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const txStore = (store, mode = "readonly") =>
  db.transaction(store, mode).objectStore(store);

const getAll = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store).getAll();
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const putItem = (store, item) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").put(item);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });

const clearStore = (store) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").clear();
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

const deleteItem = (store, id) =>
  new Promise((res, rej) => {
    const r = txStore(store, "readwrite").delete(id);
    r.onsuccess = () => res();
    r.onerror = () => rej(r.error);
  });

async function seedDefaultPairFromMembers(members) {
  const pairs = await getAll("cap_tham_gia_lam_viec");
  if (pairs.length > 0) return;

  const row = { ten_nhom: "Tiểu đội mặc định (tối đa 12)" };
  for (let i = 1; i <= 12; i++) {
    row[`id_tv${i}`] = members[i - 1]?.id ?? null;
  }
  await putItem("cap_tham_gia_lam_viec", row);
}

async function seedIfEmpty() {
  let members = await getAll("thanh_vien");
  if (members.length === 0) {
    for (const m of DEFAULT_MEMBERS) {
      await putItem("thanh_vien", {
        ten_thanh_vien: m.ten_thanh_vien,
        chuc_vu: m.chuc_vu
      });
    }
    members = await getAll("thanh_vien");
  }

  await seedDefaultPairFromMembers(members);

  const tasks = await getAll("cong_viec");
  if (tasks.length === 0) {
    await putItem("cong_viec", {
      id_ctgcv: 1,
      chi_tiet: "Công việc tiểu đội hằng ngày"
    });
  }

  const meta = await getAll("meta");
  if (!meta.find((m) => m.id === "cursor")) {
    await putItem("meta", { id: "cursor", index: 0 });
  }
}

// --- Tabs ---
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    refreshAll();
  });
});

// --- Backup / Restore JSON ---
document.getElementById("btn-export").addEventListener("click", async () => {
  const payload = {
    schema: "tieu_doi_v2",
    exported_at: new Date().toISOString(),
    stores: {}
  };
  for (const s of STORES) payload.stores[s] = await getAll(s);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tieu-doi-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("file-import").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data?.stores || typeof data.stores !== "object") {
      throw new Error("File JSON không hợp lệ");
    }
    for (const s of STORES) {
      if (!Array.isArray(data.stores[s])) continue;
      await clearStore(s);
      for (const row of data.stores[s]) {
        if (s === "thanh_vien") {
          await putItem(s, {
            ...(row.id ? { id: Number(row.id) } : {}),
            ten_thanh_vien: row.ten_thanh_vien ?? row.ho_ten ?? "",
            chuc_vu: row.chuc_vu ?? "Học viên"
          });
        } else {
          await putItem(s, row);
        }
      }
    }
    await refreshAll();
    alert("Đã khôi phục dữ liệu thành công.");
  } catch (err) {
    alert(`Lỗi nhập JSON: ${err.message}`);
  } finally {
    e.target.value = "";
  }
});

// --- Form Thành viên (chỉ id, ten_thanh_vien, chuc_vu) ---
const mForm = document.getElementById("member-form");
const mNameInput = document.getElementById("m-name");
const mRoleInput = document.getElementById("m-role");
const mIdInput = document.getElementById("m-id");

// Ẩn bớt input SĐT / Tuổi nếu index.html cũ vẫn còn thẻ đó
["m-phone", "m-age"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.required = false;
    el.style.display = "none";
  }
});

mForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = mIdInput.value;
  const record = {
    ten_thanh_vien: mNameInput.value.trim(),
    chuc_vu: mRoleInput.value.trim()
  };
  if (idVal) record.id = Number(idVal);
  await putItem("thanh_vien", record);
  mForm.reset();
  mIdInput.value = "";
  await refreshAll();
});

document.getElementById("m-cancel").onclick = () => {
  mForm.reset();
  mIdInput.value = "";
};

async function renderMembers() {
  const list = await getAll("thanh_vien");
  list.sort((a, b) => a.id - b.id);
  document.getElementById("member-list").innerHTML = list.map((m) => `
    <div class="card">
      <div>
        <strong>#${m.id} - ${escapeHtml(m.ten_thanh_vien)}</strong>
        <div class="meta">Chức vụ: ${escapeHtml(m.chuc_vu)}</div>
      </div>
      <div class="actions">
        <button onclick="editMember(${m.id})">Sửa</button>
        <button class="danger" onclick="removeMember(${m.id})">Xóa</button>
      </div>
    </div>
  `).join("");
}

window.editMember = async (id) => {
  const m = (await getAll("thanh_vien")).find((x) => x.id === id);
  if (!m) return;
  mIdInput.value = m.id;
  mNameInput.value = m.ten_thanh_vien;
  mRoleInput.value = m.chuc_vu;
};

window.removeMember = async (id) => {
  await deleteItem("thanh_vien", id);
  await refreshAll();
};

// --- Form Công việc ---
const tForm = document.getElementById("task-form");
tForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = document.getElementById("t-id").value;
  const record = {
    id_ctgcv: Number(document.getElementById("t-pair").value),
    chi_tiet: document.getElementById("t-detail").value.trim()
  };
  if (idVal) record.id = Number(idVal);
  await putItem("cong_viec", record);
  tForm.reset();
  document.getElementById("t-id").value = "";
  await refreshAll();
});

document.getElementById("t-cancel").onclick = () => {
  tForm.reset();
  document.getElementById("t-id").value = "";
};

async function renderTasks() {
  const [tasks, pairs] = await Promise.all([
    getAll("cong_viec"),
    getAll("cap_tham_gia_lam_viec")
  ]);
  const pairMap = Object.fromEntries(pairs.map((p) => [p.id, p]));

  document.getElementById("t-pair").innerHTML = pairs
    .map((p) => `<option value="${p.id}">Cặp #${p.id}${p.ten_nhom ? ` - ${escapeHtml(p.ten_nhom)}` : ""}</option>`)
    .join("");

  document.getElementById("task-list").innerHTML = tasks.map((t) => `
    <div class="card">
      <div>
        <strong>CV #${t.id}: ${escapeHtml(t.chi_tiet)}</strong>
        <div class="meta">Mã cặp tham gia (id_ctgcv): #${t.id_ctgcv} (${escapeHtml(pairMap[t.id_ctgcv]?.ten_nhom || "")})</div>
      </div>
      <div class="actions">
        <button onclick="editTask(${t.id})">Sửa</button>
        <button class="danger" onclick="removeTask(${t.id})">Xóa</button>
      </div>
    </div>
  `).join("");
}

window.editTask = async (id) => {
  const t = (await getAll("cong_viec")).find((x) => x.id === id);
  if (!t) return;
  document.getElementById("t-id").value = t.id;
  document.getElementById("t-pair").value = t.id_ctgcv;
  document.getElementById("t-detail").value = t.chi_tiet;
};

window.removeTask = async (id) => {
  await deleteItem("cong_viec", id);
  await refreshAll();
};

// --- Form Phân việc cắt lát liên tục (không lặp lại tới khi hết vòng) ---
function extractPairMemberIds(pair, members) {
  const sortedIds = [...members].sort((a, b) => a.id - b.id).map((m) => m.id);
  if (!pair) return sortedIds;

  const validSet = new Set(sortedIds);
  const picked = [];
  for (let i = 1; i <= 12; i++) {
    const val = Number(pair[`id_tv${i}`]);
    if (val && validSet.has(val) && !picked.includes(val)) {
      picked.push(val);
    }
  }
  return picked.length ? picked : sortedIds;
}

const aForm = document.getElementById("assign-form");
aForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const taskId = Number(document.getElementById("a-task").value);
  const needCount = Math.max(1, Number(document.getElementById("a-count").value));
  const usePair = document.getElementById("a-use-pair").checked;

  const [members, tasks, pairs, metaList] = await Promise.all([
    getAll("thanh_vien"),
    getAll("cong_viec"),
    getAll("cap_tham_gia_lam_viec"),
    getAll("meta")
  ]);

  const task = tasks.find((t) => t.id === taskId);
  if (!task || members.length === 0) {
    return alert("Cần có ít nhất 1 thành viên và 1 công việc.");
  }

  const pair = pairs.find((p) => p.id === task.id_ctgcv);
  const pool = usePair
    ? extractPairMemberIds(pair, members)
    : [...members].sort((a, b) => a.id - b.id).map((m) => m.id);

  if (needCount > pool.length) {
    return alert(`Số người cần phân (${needCount}) đang lớn hơn danh sách hiện có (${pool.length}).`);
  }

  const cursorMeta = metaList.find((m) => m.id === "cursor") || { id: "cursor", index: 0 };
  let start = cursorMeta.index % pool.length;

  // Cắt lát liên tục từ vị trí start; hết cuối mảng thì quay vòng về đầu
  const picked = [];
  for (let i = 0; i < needCount; i++) {
    picked.push(pool[(start + i) % pool.length]);
  }

  const nextIndex = (start + needCount) % pool.length;
  const stamp = new Date().toISOString();

  for (const tvId of picked) {
    await putItem("phan_viec", {
      id_cv: task.id,
      id_tv: tvId,
      tong_thanh_vien: needCount,
      created_at: stamp
    });
  }

  await putItem("meta", { id: "cursor", index: nextIndex });
  await renderAssignments();
});

// document.getElementById("a-reset-cursor").onclick = async () => {
//   await putItem("meta", { id: "cursor", index: 0 });
//   await renderAssignments();
//   alert("Đã reset con trỏ vòng về người đầu tiên.");
// };

async function renderAssignments() {
  const [assigns, tasks, members, metaList] = await Promise.all([
    getAll("phan_viec"),
    getAll("cong_viec"),
    getAll("thanh_vien"),
    getAll("meta")
  ]);

  const sortedMembers = [...members].sort((a, b) => a.id - b.id);
  const taskMap = Object.fromEntries(tasks.map((t) => [t.id, t]));
  const memberMap = Object.fromEntries(sortedMembers.map((m) => [m.id, m]));
  const cursorIdx = (metaList.find((m) => m.id === "cursor")?.index ?? 0) % Math.max(1, sortedMembers.length);
  const nextMember = sortedMembers[cursorIdx];

  document.getElementById("a-task").innerHTML = tasks
    .map((t) => `<option value="${t.id}">CV #${t.id} - ${escapeHtml(t.chi_tiet)}</option>`)
    .join("");

  const grouped = new Map();
  for (const a of assigns) {
    const key = `${a.created_at || ""}__${a.id_cv}__${a.tong_thanh_vien}`;
    if (!grouped.has(key)) grouped.set(key, { ...a, members: [] });
    grouped.get(key).members.push(a.id_tv);
  }

  const headerInfo = nextMember
    ? `<div class="card"><div class="meta">Vị trí con trỏ tiếp theo: <strong>#${nextMember.id} ${escapeHtml(nextMember.ten_thanh_vien)}</strong> (${cursorIdx + 1}/${sortedMembers.length})</div></div>`
    : "";

  const rows = [...grouped.values()].reverse().map((r) => {
    const names = r.members
      .map((id) => `#${id} ${memberMap[id]?.ten_thanh_vien || ""}`)
      .join(", ");
    return `
      <div class="card">
        <div>
          <strong>CV #${r.id_cv}: ${escapeHtml(taskMap[r.id_cv]?.chi_tiet || "")}</strong>
          <div class="meta">Số lượng: ${r.tong_thanh_vien} · Đã cắt: ${escapeHtml(names)}</div>
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("assign-list").innerHTML = headerInfo + rows;
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

async function refreshAll() {
  await Promise.all([renderMembers(), renderTasks(), renderAssignments()]);
}

(async function init() {
  db = await openDB();
  await seedIfEmpty();
  await refreshAll();
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  }
})();