// Мост между окном и программой. Сайту ничего из системы не открываем — только признак «запущено в программе».
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('doxgenerDesktop', { isDesktop: true, platform: process.platform });
