function doPost(e) {
  // Inicializa o lock para prevenir Race Conditions
  var lock = LockService.getScriptLock();
  lock.waitLock(10000); 

  try {
    var params = JSON.parse(e.postData.contents);
    var plan = SpreadsheetApp.getActiveSpreadsheet();
    
    var monthNames = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];
    var currentDate = new Date();
    var currentMonth = monthNames[currentDate.getMonth()];
    var sheet = plan.getSheetByName(currentMonth);
    
    if (!sheet) {
      return ContentService.createTextOutput("Erro: Aba do mês atual nao encontrada.");
    }
    
    var formattedDate = Utilities.formatDate(currentDate, "GMT-03:00", "dd/MM/yyyy");
    var columnAValues = sheet.getRange("A:A").getValues();
    var targetRow = 0;
    
    // Varredura para encontrar a primeira linha vazia na coluna de datas
    for (var i = 1; i < columnAValues.length; i++) {
      if (columnAValues[i][0] === "") {
        targetRow = i + 1;
        break;
      }
    }
    
    if (targetRow === 0) targetRow = columnAValues.length + 1;
    
    // Insere o payload mapeado no intervalo correspondente
    var targetRange = sheet.getRange(targetRow, 1, 1, 5);
    targetRange.setValues([[formattedDate, params.pagamento, params.servico, params.descricao, params.valor]]);
    
    return ContentService.createTextOutput("Sucesso");
  } catch(err) {
    return ContentService.createTextOutput("Erro interno do servidor: " + err.message);
  } finally {
    // Libera o semaforo obrigatoriamente apos a operacao
    lock.releaseLock(); 
  }
}