/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar / Rutik Mandlik  					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Email Common Functionality			        	    */
/* Library/Service Name     :  EmailCommon.xsjslib                                  */
/************************************************************************************/

// Importing Common Library
$.import("ARBDR.MTG.EmailBuilder.Library", "CPI_EmailNotification");
var CPIEmailNotification = $.ARBDR.MTG.EmailBuilder.Library.CPI_EmailNotification;

$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;
var ErrorMsg = common.ErrorMsg;

// *********************************************************************************************//
function escapeRegExp(string) {
	return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // $& means the whole matched string
}

// *********************************************************************************************//
function replaceAll(str, find, replace) {
	return str.replace(new RegExp(escapeRegExp(find), 'g'), replace);
}

// *********************************************************************************************//
// Function to get email Template( Body, Subject ) from table:
function getEmailTemplate(object) {
	try {
	    var query,pstmt,rs,EmailDetails = {};
	    query =	' SELECT SUBJT, EMLBD FROM "ARBDR"."MTG_M_EMTMP" WHERE ISDEL = \'0\' AND LOWER(STATS) = LOWER(\'active\') AND  SEQID = ?  ';
		pstmt = object.conn.prepareStatement(query);
		pstmt.setInteger(1, object.SEQID);           
		rs = pstmt.executeQuery(); 
		while (rs.next()) {
		    
			EmailDetails.Subject = rs.getNString(1);   
			EmailDetails.Body = rs.getNString(2);   
		}
		return EmailDetails;

	} catch (e) {
		throw ErrorMsg;
	}
}


// *********************************************************************************************//
// Function to create Email Log
function CreateEmailAuditLog( object ){
    
    try {
		var cstmt = object.conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateEmailSummary\"(?,?,?,?,?, ?,?,?,?,?)");
		cstmt.setNString( 1, object.TO.toString() );     // Send To', 
		cstmt.setNString( 2, object.CC.toString() );     // CC', 
		cstmt.setInteger( 3, object.SEQID );             // Email Template Sequence ID',
		cstmt.setNString( 4, object.SUBJT );             // Subject', 
		cstmt.setNString( 5, object.EMLBD );             // Email Body', 
		cstmt.setNString( 6, object.APPNM );             // Application name', 
		cstmt.setNString( 7, object.SRVNM );             // Service Name', 
		cstmt.setNString( 8, object.STATS );             // Status- ACTIVCE INACTIVE', 
		cstmt.setNString( 9, object.ERRMSG );            // Error message', 
		cstmt.setInteger(10, object.REFID );             // Reference case id: FOREIGN KEY',      
		cstmt.execute();
		
	} catch (e) {
		
		throw ErrorMsg;
	}
} 


// *********************************************************************************************//
// Function to resend 
function EmailResend(param) {
	var  query, pstmt, after, rs, oInput, returnobj, conn, oReSendEmail, Result, ATTACHMENTS = [] ;
	
	try {
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload

            oInput = JSON.parse(common.aesDecode( conn, rs.getNString(1)));
			oReSendEmail = oInput.reSendEmail;


            // Query to Get data from operational Table.
    		query =	' SELECT TO, CC, SEQID, SUBJT, EMLBD, APPNM, SRVNM, STATS, ERRMSG, REFID '+
                    ' FROM "ARBDR"."MTG_T_EMLOG" WHERE ISDEL = \'0\' AND EMLOG = ? ';
    		pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, oReSendEmail.EMAILID );             // Paramter operational Id
    		rs = pstmt.executeQuery(); 
    		if (rs.next()) {
    		    
    		    Result = {};
    		    Result.TO               =  rs.getNString(1) || '';  // 
    		    Result.CC               =  rs.getNString(2) || '';  // 
    		    Result.SEQID            =  rs.getInteger(3) || 0;   // 
    		    Result.Subject          =  rs.getNString(4) || '';  // 
    		    Result.emailBody        =  rs.getNString(5) || '';  // 
    		    Result.ApplicationName  =  rs.getNString(6) || '';  // 
    		    Result.ServiceName      =  rs.getNString(7) || '';  // 
    		    Result.Status           =  rs.getNString(8) || '';  // 
    		    Result.ErrorMessage     =  rs.getNString(9) || '';  // 
    		    Result.referanceID      =  rs.getInteger(10) || 0;  // 
    		    
    		}
    		Result.TO = Result.TO === '' ? [] : Result.TO.split(",");
    		Result.CC = Result.CC === '' ? [] : Result.CC.split(",");    		
    		

    		var result = CPIEmailNotification.sendEmail( conn, Result.TO, Result.CC, Result.Subject, Result.emailBody, ATTACHMENTS);

            // Email Audit log
	        var eObj = {
	            "conn"   : conn,
		        "TO"     : Result.TO,                           // Send To', 
		        "CC"     : Result.CC,                           // CC', 
		        "SEQID"  : Result.SEQID,                        // Email Template Sequence ID',
		        "SUBJT"  : Result.Subject,                      // Subject', 
		        "EMLBD"  : Result.emailBody,                    // Email Body', 
		        "APPNM"  : Result.ApplicationName,              // Application name', 
		        "SRVNM"  : "EmailBuilder/Library/EmailCommon/EmailResend",      // Service Name', 
		        "STATS"  : result || '',                        // Status- ACTIVCE INACTIVE', 
		        "ERRMSG" : "",                                  // Error message', 
		        "REFID"  : Result.referanceID                   // Reference case id: FOREIGN KEY',
		    };
            CreateEmailAuditLog( eObj );

		}
		returnobj = {
			"Success": "Email sended"
		};

		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? '); // Updated record's TECHAUDITID as Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute(); // Execute Statement
    }
    catch (e) {
        var obj = {
			"ApplicationName": 'Meeting',
			"ServiceName"    : 'MTG/EmailBuilder/Library/EmailCommon/EmailResend',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : Result.referanceID || 0
           
		};
		common.dbErrorLog(obj); 
        
         throw ErrorMsg;

    }	
	
}


/*****************************************************************************************************/






















