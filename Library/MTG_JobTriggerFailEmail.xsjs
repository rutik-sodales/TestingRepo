/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  					                                    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :              			        	                    */
/* Library/Service Name     :                                                       */
/************************************************************************************/

// Importing Common Library
$.import("ARBDR.MTG.EmailBuilder.Library", "EmailCommon");
var EmailCommon = $.ARBDR.MTG.EmailBuilder.Library.EmailCommon;

// Importing Common Library
$.import("ARBDR.MTG.EmailBuilder.Library", "CPI_EmailNotification");
var CPIEmailNotification = $.ARBDR.MTG.EmailBuilder.Library.CPI_EmailNotification;

$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;
var ErrorMsg = common.ErrorMsg;                     // Common Error message


function handelPost( input ) {
    
    // Access parameters defined in the .xsjob file
    var actId = input.actId; 
    
	// If the payload is empty, set HTTP Response status to Error
	if ( actId === undefined ) {
		return {
			"myResult": "Missing BODY"
		}; 
	}
	
    try {
        var conn, pstmt, rs, query, RSLT = '', METID = '', SEQID = '', result, returnObject = [];
        conn = $.db.getConnection();
        
        // variable declaration
	    var query, pstmt, after, rs, oInput, returnobj, conn, sendEmail = [];
        var EmailSubject, EmailBody, TO = [], CC = [], ATTACHMENTS = [], obj, EmailDetails, Link, ASSIGNTO, CANUMBER, PRIORITY, DUEDATE, ACTIONREQUIRED, dueDtObj ;
        var Originator, OriginatorId, OriginatorMail, METNM, METID;
    
//************************************************************************************************************************   
        // Query to get meeting data

        TO = []; 
        query = ' SELECT TOP 1 T.ATOID, T.ACTID, T1.VALUE AS SVRTY , T.DUEDT, M.METNM, T.ACTRQ, T.METID, E.EMPID, E.EMPNM, E.EMAIL  '+
                ' FROM "ARBDR"."MTG_T_CACTN" T                                                                                      '+
                ' LEFT JOIN "ARBDR"."MTG_M_MSTDT" T1 ON T.SVRTY = T1.SEQID AND T1.ISDEL = \'0\'                                     '+
                ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\'   '+
                ' LEFT JOIN "ARBDR"."M_EMPDT" E ON LOWER( T.ATOID ) = LOWER( E.EMPID ) AND E.ISDEL= \'0\'                           '+
                ' WHERE T.ISDEL = \'0\' AND T.BLFLG IN (\'0\',\'1\',\'2\') AND T.STATS IN ( 26, 27 ) AND T.ACTID = ?                ';                                                                          
        pstmt = conn.prepareStatement(query);
        pstmt.setInteger(1, actId );             // Employee Id
		rs = pstmt.executeQuery();
	    if(rs.next()){
		    
		    ASSIGNTO        = rs.getNString(1) || '';               // assigned to ID
		    CANUMBER        = rs.getInteger(2) || '';               // corrective action number
		    PRIORITY        = rs.getNString(3) || '';               // priority
		    dueDtObj        = rs.getDate(4);
            DUEDATE         = dueDtObj ? dueDtObj.toISOString().split("T")[0] : '';
		    METNM           = rs.getNString(5) || '';               // meeting number
		    ACTIONREQUIRED  = rs.getNString(6) || '';               // action required
		    METID           = rs.getInteger(7);                     // meeting id
		    OriginatorId    = rs.getNString(8) || '';               // originator id
		    Originator      = rs.getNString(9) || '';               // originator name 
		    OriginatorMail  = rs.getNString(10) || '';              // originator email
		    
		    TO.push( OriginatorMail );
		    
		    // Fetching Email Template 
    		EmailDetails = EmailCommon.getEmailTemplate( { conn: conn, SEQID: 3 } );
    		
    		// Creating link for portal
            Link = common.GetPortalLink( OriginatorId, METID, conn );
            
            
            if( Object.keys(EmailDetails).length !== 0 ) {
        		
        		EmailSubject = EmailDetails.Subject;
        		EmailBody = EmailDetails.Body;
                EmailBody = EmailCommon.replaceAll( EmailBody, '#CAASSIGNTO', Originator );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#CANUMBER', CANUMBER );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#PRIORITY', PRIORITY );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#TARGETDATE', DUEDATE );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGNO', METNM );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#ACTIONREQUIRE', ACTIONREQUIRED );
                EmailBody = EmailCommon.replaceAll( EmailBody, '#LINK', Link );
    		    
    		    //function call to send mail
        		var result = CPIEmailNotification.sendEmail(conn, TO, CC, EmailSubject, EmailBody, ATTACHMENTS);
                  
                // Email Audit log
                var eObj = {
                    "conn"   : conn,
        	        "TO"     : TO,                                  // Send To', 
        	        "CC"     : CC,                                  // CC', 
        	        "SEQID"  : 3,                                   // Email Template Sequence ID',
        	        "SUBJT"  : EmailSubject,                        // Subject', 
        	        "EMLBD"  : EmailBody,                           // Email Body', 
        	        "APPNM"  : "Meeting",                           // Application name', 
        	        "SRVNM"  : "emailCorrectiveActionAssigned",     // Service Name', 
        	        "STATS"  : result || '',                        // Status- ACTIVCE INACTIVE', 
        	        "ERRMSG" : "",                                  // Error message', 
        	        "REFID"  : METID                                // Reference meeting id: FOREIGN KEY',
            	};
                EmailCommon.CreateEmailAuditLog( eObj );
                
                
                // // Procedure call to set BLFLG = 1 (if email send)
                // var cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::PrUpdateCorrectiveActionEmailFlag\"( ? )"); //preparing callable statement
                // cstmt.setInteger(1,  CANUMBER );             // Assigned To(ID)
                // cstmt.execute();
                
	        }
		}

        conn.commit();
        conn.close();
        return 'Email trigger successful';
 
    } catch (e) {
        var obj = {
			"ApplicationName": "Meeting-schedular",
			"ServiceName"    : '/ARBDR/MTG/Library/MTG_JobTriggerFailEmail.xsjs::handelPost',
			"Payload"        : '',
			"ErrorText"      : e.toString(),
			"METID"          : 0
		};
		common.dbErrorLog(obj);
        throw ErrorMsg;
    } 
}

// function validateInput() {
//     return true;
// } 
// function processRequest() {
//     if (validateInput()) {
//         try {
//             switch ($.request.method) {
//                 case $.net.http.POST: // POST method is used. 
//                     $.response.setBody(JSON.stringify(handelPost()));
//                     break;
//                 default:
//                     $.response.status = $.net.http.METHOD_NOT_ALLOWED;
//                     $.response.setBody("Wrong request method");
//                     break;
//             }
//             $.response.contentType = "application/json"; // Setting content type to application/json  
//         } catch (e) {
//             $.response.status = $.net.http.INTERNAL_SERVER_ERROR;
//             $.response.setBody("Failed to execute action: " + e.toString());
//         }
//     }
// }
// processRequest();

