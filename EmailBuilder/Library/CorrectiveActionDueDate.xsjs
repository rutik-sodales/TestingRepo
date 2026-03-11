/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Rutik Mandlik  					                    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Job Scheduled Email            			        	*/
/* Library/Service Name     :  CorrectiveActionDueDate.xsjs                         */
/************************************************************************************/

// Importing Common Library
$.import("ARBDR.MTG.EmailBuilder.Library", "EmailCommon");
var EmailCommon = $.ARBDR.MTG.EmailBuilder.Library.EmailCommon;

$.import("ARBDR.MTG.EmailBuilder.Library", "CPI_EmailNotification");
var CPIEmailNotification = $.ARBDR.MTG.EmailBuilder.Library.CPI_EmailNotification;


$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;
var ErrorMsg = common.ErrorMsg;                     // Common Error message

function handleGet() {
    
    
        var conn = $.db.getConnection();
        var query, pstmt,rs;
        var EmailSubject, EmailBody, TO = [], CC = [], ATTACHMENTS = [],EmailDetails, Link, CCLink, CANUMBER, PRIORITY, DUEDATE, ACTIONREQUIRED, dueDtObj, ASSIGNTO ;
        var Originator, OriginatorId, OriginatorMail, ManagerID, ManagerMail, METNM, METID;
	  
	
	try {
        // Querry to fetch due records
		 var query1 = ' SELECT ACTID ' +
                    ' FROM "ARBDR"."MTG_T_CACTN" T '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\' ' +
                    ' WHERE  T.ISDEL = \'0\' AND T.DUEDT = CURRENT_DATE ';
        var pstmt1  = conn.prepareStatement(query1);
    	var	rs1 = pstmt1.executeQuery();
    	while(rs1.next()){
        var ACTID   = rs1.getInteger(1) || '';  // CORRECTIVE ACTION ID
        
        TO.length = 0;
        CC.length = 0;
    		
      /*****************************************Incident Details ***********************************************/
    
            // Query to Get data from corrective action table Table.
            query = ' SELECT T.ATOID, T.ACTID, T1.VALUE AS SVRTY , T.DUEDT, M.METNM, T.ACTRQ, T.METID, E.EMPID, E.EMPNM, E.EMAIL,E2.EMPID AS MANAGER_ID, E2.EMAIL AS MANAGER_EMAIL'+
                    ' FROM "ARBDR"."MTG_T_CACTN" T '+
                    ' LEFT JOIN "ARBDR"."MTG_M_MSTDT" T1 ON T.SVRTY = T1.SEQID AND T1.ISDEL = \'0\' '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\' ' +
                    ' LEFT JOIN "ARBDR"."M_EMPDT" E ON LOWER( T.ATOID ) = LOWER( E.EMPID ) AND E.ISDEL = \'0\' '+
                    ' LEFT JOIN "ARBDR"."M_EMPDT" E2 ON LOWER( E.MGRID ) = LOWER( E2.EMPID ) AND E2.ISDEL = \'0\' '+
                    ' WHERE T.ACTID = ? AND T.ISDEL = \'0\'  AND T.STATS != 29 ';
            pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, ACTID);                     // PARAMTER CORRECTIVE ACTION ID
    		rs = pstmt.executeQuery();
    		if(rs.next()){
    		    ASSIGNTO        = rs.getNString(1) || '';   // ASSIGN TO ID
    		    CANUMBER        = rs.getInteger(2) || '';   // CRRECTIVE ACTION NUMBEr
    		    PRIORITY        = rs.getNString(3) || '';   // SEVERITY
    		    dueDtObj        = rs.getDate(4);            // DUE DATE
                DUEDATE         = dueDtObj ? dueDtObj.toISOString().split("T")[0] : '';
    		    METNM           = rs.getNString(5) || '';   // Meeting name
    		    ACTIONREQUIRED  = rs.getNString(6) || '';   // Action required
    		    METID           = rs.getInteger(7);         // Meeting Id
    		    OriginatorId    = rs.getNString(8) || '';   // Originator Id
    		    Originator      = rs.getNString(9) || '';   // Originatore nam
    		    OriginatorMail  = rs.getNString(10) || '';  // Originator Email
    		    ManagerID       = rs.getNString(11);        // Manager ,Id
    		    ManagerMail     = rs.getNString(12) || '';  // Manager ,mailId
    		    
    		    TO.push( OriginatorMail );
    		    CC.push(ManagerMail);
    		    
    		    // Fetching Email Template 
        		EmailDetails = EmailCommon.getEmailTemplate( { conn: conn, SEQID: 5 } );
        		
        		// Creating link for portal
                Link = common.GetPortalLink( OriginatorId, METID, conn );
                CCLink = common.GetPortalLink( ManagerID, METID, conn );
             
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
                    EmailBody = EmailCommon.replaceAll( EmailBody, '#CCLINK', CCLink );
        		
            		var result = CPIEmailNotification.sendEmail(conn, TO, CC , EmailSubject, EmailBody, ATTACHMENTS);

                    // Email Audit log
                    var eObj = {
                        "conn"   : conn,
            	        "TO"     : TO,                                  // Send To', 
            	        "CC"     : CC,                                  // CC', 
            	        "SEQID"  : 5,                                   // Email Template Sequence ID',
            	        "SUBJT"  : EmailSubject,                        // Subject', 
            	        "EMLBD"  : EmailBody,                           // Email Body', 
            	        "APPNM"  : "Meeting",                           // Application name', 
            	        "SRVNM"  : "emailCorrectiveActionAssigned",     // Service Name', 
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
 


