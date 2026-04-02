// ⚠️ 請填入你的 Client ID 與 Spreadsheet ID
const CLIENT_ID = '275959249276-nkuaan6gj5v7ho020q71os5j9lqvclcu.apps.googleusercontent.com';
const SPREADSHEET_ID = '1Buq9agvdL9674P2H85xZa6pDLD_cXerYsrF1x9toMX8';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

let tokenClient;
let gapiInited = false;
let gisInited = false;
let sheetData = [];
let fieldData = [];
let categoryChart;

// -----------------------------
function gapiLoaded() {
  gapi.load('client', initializeGapiClient);
}

async function initializeGapiClient() {
  await gapi.client.init({
    apiKey: '',
    discoveryDocs: ["https://sheets.googleapis.com/$discovery/rest?version=v4"]
  });
  gapiInited = true;
}

function gisLoaded() {
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: '',
  });
  gisInited = true;
  renderLoginButton();
}

// -----------------------------
function renderLoginButton() {
  const btn = document.getElementById('login-btn');
  btn.innerHTML = '<button id="login">登入 Google 帳號</button>';
  document.getElementById('login').addEventListener('click', handleAuthClick);
}

function handleAuthClick() {
  tokenClient.callback = async (resp) => {
    if (resp.error !== undefined) throw resp;
    await loadData();
    populateFields();

    const monthInput = document.getElementById('month-filter');
    const today = new Date();
    monthInput.value = today.toISOString().slice(0,7);
    renderChart();
  };

  if (gapi.client.getToken() === null) {
    tokenClient.requestAccessToken({prompt: 'consent'});
  } else {
    tokenClient.requestAccessToken({prompt: ''});
  }
}

// -----------------------------
async function loadData() {
  const recordResp = await gapi.client.sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: '記帳紀錄!A2:G',
  });
  sheetData = recordResp.result.values || [];

  const fieldResp = await gapi.client.sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: '欄位表!A2:C',
  });
  fieldData = fieldResp.result.values || [];
}

// -----------------------------
function populateFields() {
  const typeSelect = document.getElementById('type');
  const categorySelect = document.getElementById('category');
  const paymentSelect = document.getElementById('payment');

  function updateOptions() {
    const selectedType = typeSelect.value;
    categorySelect.innerHTML = '';
    paymentSelect.innerHTML = '';

    fieldData.forEach(([type, category, payment]) => {
      if (type === selectedType || type === '') {
        if (category) categorySelect.innerHTML += `<option value="${category}">${category}</option>`;
        if (payment) paymentSelect.innerHTML += `<option value="${payment}">${payment}</option>`;
      }
    });
  }

  typeSelect.addEventListener('change', updateOptions);
  updateOptions();

  document.getElementById('record-form').addEventListener('submit', addRecord);
}

// -----------------------------
async function addRecord(e) {
  e.preventDefault();
  const date = document.getElementById('date').value;
  const type = document.getElementById('type').value;
  const category = document.getElementById('category').value;
  const payment = document.getElementById('payment').value;
  const amount = document.getElementById('amount').value;
  const description = document.getElementById('description').value;
  const id = Date.now();

  const newRow = [id, date, type, category, amount, description, payment];

  await gapi.client.sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: '記帳紀錄!A:G',
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    resource: { values: [newRow] }
  });

  sheetData.push(newRow);
  renderChart();
  e.target.reset();
  document.getElementById('date').valueAsDate = new Date();
}

// -----------------------------
function renderChart() {
  const ctx = document.getElementById('category-chart').getContext('2d');
  const monthValue = document.getElementById('month-filter').value;

  let incomeTotal = 0;
  let expenseTotal = 0;
  const tableData = {}; // key = type_category

  sheetData.forEach(([id, date, type, category, amount, description]) => {
    if (monthValue && date.slice(0,7) !== monthValue) return;
    const num = parseFloat(amount);

    if (type === '收入') incomeTotal += num;
    else if (type === '支出') expenseTotal += num;

    const key = `${type}_${category}`;
    if (!tableData[key]) tableData[key] = { total: 0, records: [] };
    tableData[key].total += num;
    tableData[key].records.push({ date, description });
  });

  // 圓餅圖：收入正數，支出負數
  const pieData = [incomeTotal, -expenseTotal];
  const pieLabels = ['收入', '支出'];
  const pieColors = ['#4BC0C0', '#FF6384'];

  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(ctx, {
    type: 'pie',
    data: {
      labels: pieLabels,
      datasets: [{ data: pieData, backgroundColor: pieColors }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            label: function(context) {
              const value = context.raw;
              return `${context.label}: ${value.toLocaleString()}`;
            }
          }
        }
      }
    }
  });

  // 分類明細表格
  const tbody = document.querySelector('#category-table tbody');
  tbody.innerHTML = '';

  Object.keys(tableData).forEach(key => {
    const [type, category] = key.split('_');
    const { total, records } = tableData[key];

    // 主列：類型、分類、總金額
    const mainRow = document.createElement('tr');
    mainRow.classList.add('category-row');
    mainRow.innerHTML = `<td>${type}</td><td>${category}</td><td>${total.toLocaleString()}</td>`;
    tbody.appendChild(mainRow);

    // 收合列：每筆紀錄日期 + 描述
    const descRow = document.createElement('tr');
    descRow.classList.add('category-desc');
    descRow.innerHTML = `<td colspan="3">${records.map(r => `${r.date} - ${r.description}`).join('<br>')}</td>`;
    tbody.appendChild(descRow);

    mainRow.addEventListener('click', () => {
      descRow.style.display = descRow.style.display === 'table-row' ? 'none' : 'table-row';
    });
  });
}

// -----------------------------
window.onload = () => {
  gapiLoaded();
  gisLoaded();
  document.getElementById('month-filter').addEventListener('change', renderChart);
  document.getElementById('date').valueAsDate = new Date();
};