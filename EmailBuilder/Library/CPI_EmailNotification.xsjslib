/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar / Rutik Mandlik  					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  CPI Email Notification			        	        */
/* Library/Service Name     :  CPI_EmailNotification.xsjslib                        */
/************************************************************************************/

// Importing Common Library
$.import("ARBDR.MTG.EmailBuilder.Library", "EmailCommon");
var EmailCommon = $.ARBDR.MTG.EmailBuilder.Library.EmailCommon;

//Env specific data
$.import("ARBDR.MTG.envConfiguration", "envConfig");
var envData = $.ARBDR.MTG.envConfiguration.envConfig;

$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;
var ErrorMsg = common.ErrorMsg;

// Function to get Token
function generateToken() {
	var oData = {},
		AccessToken = '',
		TokenType = '';
	var dest = $.net.http.readDestination("ARBDR.MTG.EmailBuilder.Library", "CPI_Token"); // Call Destination to generate Access Token
	var client = new $.net.http.Client();

	var req = new $.web.WebRequest($.net.http.POST, "/oauth2/api/v1/token?grant_type=client_credentials");
	req.headers.set("Content-Type", "application/json");
	client.request(req, dest);
	var response = client.getResponse();
	oData = JSON.parse(response.body.asString());
	if (oData.access_token === null) {
		AccessToken = '';
	} else {
		AccessToken = oData.access_token;
	}
	if (oData.token_type === null) {
		TokenType = '';
	} else {
		TokenType = oData.token_type;
	}
	return TokenType + ' ' + AccessToken;
}


// SMTP Sodales API
// /***************************************************************************************/
function sendEmail(conn, TO, CC, SUBJECT, TEXT, ATTACHMENTS) {

	try {
	    // declare variable
	    var dest1, client1, req1, returnvalue, Payload, cstmt, Token;
		
		// calling function to get token
		Token = generateToken();

        dest1 = $.net.http.readDestination("ARBDR.MTG.EmailBuilder.Library", "CPI");    // Destination to connect with Success Factor API
        client1 = new $.net.http.Client();                                              // Client to send request and Retrieve responses
        req1 = new $.web.WebRequest($.net.http.POST, envData.Email_Path );              // destination
        req1.headers.set("Content-Type", "application/json");                           // Set content type header in request


      

		// Prepare the request payload
		const attachmentsArray = ATTACHMENTS.map(attachment => ({
			"filename"  : attachment.filename,      // Filename of the attachment
			"content"   : attachment.contentBase64, // Base64 encoded content of the attachment
			"type"      : attachment.mimeType       // MIME type of the attachment
		}));
		req1.headers.set("Authorization", Token);   // Set Authorization header in request

		Payload = {
			"TO"        : TO,                       //TO
			"CC"        : CC,
			"SUBJECT"   : SUBJECT,
			"BODY"      : TEXT,
			"ATTACHMENTS": attachmentsArray         // Include attachments in the payload
		};

		req1.contentType = 'application/json';      // Set request's content type
		req1.setBody(JSON.stringify(Payload));
		client1.request(req1, dest1);
		var response = client1.getResponse();
		
        return (response.status === 200 || response.status === 201) ? 'Success' : 'Error';  

	} catch (e) {
		
        throw ErrorMsg;
	}
}


// Graph API
/***************************************************************************************/

// function sendEmail( conn, TO, CC, SUBJECT, TEXT, ATTACHMENTS = []) {
    
//     try {
//         // Variable Declaration
// 	    var dest1, client1, req1, returnvalue, Payload, cstmt, Token, address, Record, resp;
//         var toRecipients = [],
// 			ccRecipients = [],
// 			attachments  = [];
			
// 		// calling function to get token	
//         Token = generateToken();	
        
// 	    dest1 = $.net.http.readDestination("ARBDR.MTG.EmailBuilder.Library", "CPI");    // Destination to connect with Success Factor API
//         client1 = new $.net.http.Client();                                              // Client to send request and Retrieve responses
//         req1 = new $.web.WebRequest($.net.http.POST, envData.Email_Path );
//     	req1.headers.set("Content-Type", "application/json");                           // Set content type header in request
//     	req1.headers.set("Authorization", Token );   // Set Authorization header in request

	    	    
// 		var Mail     = {};
// 		Mail.message = {};            // mail object

// 		var body = {};
// 		body.contentType  = 'HTML';   // set content type of body
// 		body.content      = TEXT;     // set body in content
 
// 		// handle if any blank string comes
// 		TO = TO.filter(elm => elm);
// 		CC = CC.filter(elm => elm);
 
// 		// function to convert array to required structure
// 		if (TO.length > 0) {
// 			toRecipients = TO.map(email => {
// 				return {
// 					emailAddress: {
// 						address: email
// 					}
// 				};
// 			});
// 		}
 
// 		// function to convert array to required structure
// 		if (CC.length > 0) {
// 			ccRecipients = CC.map(email => {
// 				return {
// 					emailAddress: {
// 						address: email
// 					}
// 				};
// 			});
// 		}

//         // function to convert attachment array to required structure
//  		for (let i = 0; i < ATTACHMENTS.length; i++) {
// 			Record = {};
// 			Record["name"]          = ATTACHMENTS[i].FILENAME || '';            // Attachment Name or File Name
// 			Record["contentBytes"]  = ATTACHMENTS[i].ATTACHMENT || '';          // decode BASE64 Attachment
// 			Record["@odata.type"]   = "#microsoft.graph.fileAttachment";
// 			attachments.push(Record);
// 		}
 
//  		// mail payload
// 		Mail.message = {
// 			"from": {
// 				"emailAddress": {
// 					"address": "infotech-adc@arabdrill.com"
// 				}
// 			 },
// 			"toRecipients"  : toRecipients || [],   // Mail set TO
// 			"ccRecipients"  : ccRecipients || [],   // Mail set CC
// 			"subject"       : SUBJECT,              // Mail Subject
// 			"body"          : body,                 // Mail Text
// 			"attachments"   : attachments || []     // attachments
// 		};
		
//     	req1.contentType = 'application/json'; // Set request's content type
//     	req1.setBody(JSON.stringify(Mail));
//         client1.request(req1, dest1);
//         resp = client1.getResponse();
//         client1.close();

//         // response
// 		return (resp.status === 202 ) ? 'Success' : 'Error';
    	
    	
// 	} catch (e) {
// 	//	$.response.status = $.net.http.INTERNAL_SERVER_ERROR;
// 		throw e;
// 	}
// }

	 





