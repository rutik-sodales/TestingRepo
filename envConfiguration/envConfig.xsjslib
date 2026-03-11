/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar                 					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  ENV Configuration    			        	        */
/* Library/Service Name     :  envConfig.xsjslib                                    */
/************************************************************************************/

/********************* DEV **********************************************************/

// CMIS Folder path
 var CMIS_Path = '/http/ADC/DEV/MET/Folder';
 
// CMIS Folder path
 var Email_Path = '/http/ADCDEV/SendMail'; 
 
// UI lounchpad portal URL for Email link
 var portal_URL = 'https://flpnwc-iw928wzebx.dispatcher.sa1.hana.ondemand.com';
 

/********************* IQA **********************************************************/
/*
// CMIS Folder path
 var CMIS_Path = '/http/ADC/IQA/MET/Folder';

// CMIS Folder path
 var Email_Path = '/http/ADCIQA/SendMail'; 
  
 
// UI lounchpad portal URL for Email link
 var portal_URL = 'https://flpnwc-rmk06mc589.dispatcher.sa1.hana.ondemand.com';
*/



/********************* CQA **********************************************************/

/*

// CMIS Folder path
 var CMIS_Path = '/http/ADC/CQA/MET/Folder';
 
  
// CMIS Folder path
 var Email_Path = '/http/ADCCQA/SendMail'; 
 
// UI lounchpad portal URL for Email link
 var portal_URL = 'https://flpnwc-h7d1w007to.dispatcher.sa1.hana.ondemand.com';
 

*/


// File need to change manually

/*
1). Remove hardcoded Email from Common CC 
2). Change SendEmail function
3). EmailBuilder/Library/CPI.xshttpdest
4). EmailBuilder/Library/CPI_Token.xshttpdest
5). MTG/Library/RLdatabaseDest.xshttpdest
*/


