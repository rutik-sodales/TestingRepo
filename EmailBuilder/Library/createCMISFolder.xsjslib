/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar                					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Create CMIS Folder   			        	        */
/* Library/Service Name     :  createCMISFolder.xsjslib                             */
/************************************************************************************/

//Env specific data
$.import("ARBDR.MTG.envConfiguration", "envConfig");
var envData = $.ARBDR.MTG.envConfiguration.envConfig;

//Common 
$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;

var ErrorMsg = common.ErrorMsg;                     // Common Error message


/********************************************** CMIS Folder *****************************************************/
// Function to generate CMIS Folder(Incident & Claim)

function createCMISFolder(folderpath, filename) {

	var AccessToken, TokenType;
	var dest, client, dest1, client1, req, req1, response, oData;

	try {
		dest = $.net.http.readDestination("ARBDR.MTG.EmailBuilder.Library", "CPI_Token"); // Call Destination to generate Access Token
		client = new $.net.http.Client();

		req = new $.web.WebRequest($.net.http.POST, "/oauth2/api/v1/token?grant_type=client_credentials");
		req.headers.set("Content-Type", "application/json");
		client.request(req, dest);
		response = client.getResponse(); 
		oData = JSON.parse(response.body.asString());

		AccessToken = oData.access_token === null ? '' : oData.access_token;
		TokenType = oData.token_type === null ? '' : oData.token_type;
		
		dest1 = $.net.http.readDestination("ARBDR.MTG.EmailBuilder.Library", "CPI");        // Destination to connect with Success Factor API
		client1 = new $.net.http.Client();                                                  // Client to send request and Retrieve responses

		req1 = new $.web.WebRequest($.net.http.POST, envData.CMIS_Path );
		req1.headers.set("Content-Type", "application/json");                               // Set content type header in request
		req1.headers.set("Authorization", TokenType + " " + AccessToken);                   // Set Authorization header in request
		req1.headers.set("Folderpath", folderpath);                                         // Set Folder Path 
		req1.headers.set("FolderName", filename);                                           // Set Folder Name

		req1.contentType = 'application/json';                                              // Set request's content type
		client1.request(req1, dest1);
		client1.getResponse();

	} catch (e) {
	    var obj = {
			"ApplicationName": "Meeting",
			"ServiceName"    : "/ARBDR/MTG/EmailBuilder/Library/createCMISFolder.xsjslib: createCMISFolder",
			"Payload"        : folderpath + '/' + filename,
			"ErrorText"      : e.toString(),
			"METID"          : 0
		};
		common.dbErrorLog(obj);
		throw ErrorMsg;
	}
}