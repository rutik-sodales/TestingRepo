 
// Importing Common Libraries
$.import("ARBDR.MTG.EmailBuilder.Library", "EmailCommon");
var EmailCommon = $.ARBDR.MTG.EmailBuilder.Library.EmailCommon;

$.import("ARBDR.MTG.EmailBuilder.Library", "CPI_EmailNotification");
var CPIEmailNotification = $.ARBDR.MTG.EmailBuilder.Library.CPI_EmailNotification;

$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;

var ErrorMsg = common.ErrorMsg;                     // Common Error message
var rateLimitErrorMsg = common.rateLimitErrorMsg;   // Common Rate Limit message

// Importing Folder path 
$.import("ARBDR.MTG.EmailBuilder.Library", "createCMISFolder");
var fpath = $.ARBDR.MTG.EmailBuilder.Library.createCMISFolder;

$.import("ARBDR.MTG.Library", "constant");
var constant = $.ARBDR.MTG.Library.constant;        // Common Constant value


// function validateField(value){
//     if(value !== undefined && value !== null && value !== ''){
//         return value;
//     }else{
//         return 0;
//     }
// }

function handleGet() {
    
    
        var conn = $.db.getConnection();
        var query, pstmt,  rs;
        var EmailSubject, EmailBody, TO = [], CC = [], ATTACHMENTS = [], EmailDetails, Link, ASSIGNTO, CANUMBER, PRIORITY, DUEDATE, ACTIONREQUIRED, dueDtObj ;
        var Originator, OriginatorId, OriginatorMail, ManagerMail, METNM, METID;
	  
	
	try {
         // Querry to fetch over due records
		 var query1 = ' SELECT ACTID ' +
                    ' FROM "ARBDR"."MTG_T_CACTN"  T '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\' ' +
                    ' WHERE  T.ISDEL = \'0\' AND T.DUEDT = ADD_DAYS(CURRENT_DATE, -1)  ';
        var pstmt1 = conn.prepareStatement(query1);
    	var	rs1 = pstmt1.executeQuery();
    	while(rs1.next()){
        var ACTID        = rs1.getInteger(1) || '';
        
        TO.length = 0;
        CC.length = 0;
    		
      /*****************************************Incident Details ***********************************************/
    
        // Query to Get data from corrective action table Table.
            query = ' SELECT T.ATOID, T.ACTID, T1.VALUE AS SVRTY , T.DUEDT, M.METNM, T.ACTRQ, T.METID, E.EMPID, E.EMPNM, E.EMAIL, E2.EMAIL AS MANAGER_EMAIL'+
                    ' FROM "ARBDR"."MTG_T_CACTN" T '+
                    ' LEFT JOIN "ARBDR"."MTG_M_MSTDT" T1 ON T.SVRTY = T1.SEQID AND T1.ISDEL = \'0\' '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\' ' +
                    ' LEFT JOIN "ARBDR"."M_EMPDT" E ON LOWER( T.ATOID ) = LOWER( E.EMPID ) AND E.ISDEL = \'0\' '+
                    ' LEFT JOIN "ARBDR"."M_EMPDT" E2 ON LOWER( E.MGRID ) = LOWER( E2.EMPID ) AND E2.ISDEL = \'0\' '+
                    ' WHERE T.ACTID = 1569 AND T.ISDEL = \'0\' AND T.STATS != 29 ';
            pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, ACTID);          // Paramter Corrective Action Id
    		rs = pstmt.executeQuery();
    		if(rs.next()){
    		    ASSIGNTO        = rs.getNString(1) || '';   // Assign to ID
    		    CANUMBER        = rs.getInteger(2) || '';   // Crrective action number
    		    PRIORITY        = rs.getNString(3) || '';   // severity
    		    dueDtObj        = rs.getDate(4);            // Due date
                DUEDATE         = dueDtObj ? dueDtObj.toISOString().split("T")[0] : '';
    		    METNM           = rs.getNString(5) || '';   // Meeting name
    		    ACTIONREQUIRED  = rs.getNString(6) || '';   // Action required
    		    METID           = rs.getInteger(7);         // Meeting Id
    		    OriginatorId    = rs.getNString(8) || '';   // Originator Id
    		    Originator      = rs.getNString(9) || '';   // Originatore nam
    		    OriginatorMail  = rs.getNString(10) || '';  // Originator Email
    		    ManagerMail     = rs.getNString(11) || '';  // Manager ,mailId
    		    
    		    TO.push( OriginatorMail );
    		    CC.push( ManagerMail );
    		    // Fetching Email Template 
        		EmailDetails = EmailCommon.getEmailTemplate( { conn: conn, SEQID: 8 } );
        		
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
        		
            		var result = CPIEmailNotification.sendEmail(conn, TO, CC, EmailSubject, EmailBody, ATTACHMENTS);
                    
                    // Email Audit log
                    var eObj = {
                        "conn"   : conn,
            	        "TO"     : TO,                                  // Send To', 
            	        "CC"     : CC,                                  // CC', 
            	        "SEQID"  : 8,                                   // Email Template Sequence ID',
            	        "SUBJT"  : EmailSubject,                        // Subject', 
            	        "EMLBD"  : EmailBody,                           // Email Body', 
            	        "APPNM"  : "Meeting",                           // Application name', 
            	        "SRVNM"  : "emailCorrectiveActionOverdue",     // Service Name', 
            	        "STATS"  : result || '',                        // Status- ACTIVCE INACTIVE', 
            	        "ERRMSG" : "",                                  // Error message', 
            	        "REFID"  : METID                                // Reference meeting id: FOREIGN KEY',
                	};
                    EmailCommon.CreateEmailAuditLog( eObj );
                    
    	        }
    		}
        }

     conn.commit();
     conn.close();    
	
    } catch (e) {
        throw ErrorMsg;
         
    }
}

function processRequest() {
    if (validateInput()) {
        try {
            switch ($.request.method) {
                case $.net.http.GET: // POST method is used. 
                    $.response.setBody(JSON.stringify(handleGet()));
                    break;
                default:
                    $.response.status = $.net.http.METHOD_NOT_ALLOWED;
                    $.response.setBody("Wrong request method");
                    break;
            }
            $.response.contentType = "application/json"; // Setting content type to application/json  
        } catch (e) {
            $.response.status = $.net.http.INTERNAL_SERVER_ERROR;
            $.response.setBody("Failed to execute action: " + e.toString());
        }
    }
}
processRequest();




