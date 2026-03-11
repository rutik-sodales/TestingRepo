/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar / Rutik Mandlik  					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Create/Update Meeting			        	        */
/* Library/Service Name     :  createUpdateMeeting.xsjslib                          */
/************************************************************************************/

/*********** Importing libraries Start *********************/
 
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

function pad(n) {
  return (n < 10 ? '0' : '') + n;
}

function findBlankKeys(obj) {
    var blankKeys = [];

    if (Array.isArray(obj)) {
        obj.forEach(function (item) {
            blankKeys = blankKeys.concat(findBlankKeys(item));
        });
    } else if (typeof obj === 'object' && obj !== null) {
        Object.keys(obj).forEach(function (key) {
            var value = obj[key];
            if (
                value === null ||
                (typeof value === 'string' && value.trim() === '')
            ) {
                blankKeys.push(key);
            } else {
                blankKeys = blankKeys.concat(findBlankKeys(value));
            }
        });
    }
    return blankKeys;
}

//Security check to Detect Duplicate Employee ID's
function checkDuplicateEmpIds(oMeeting, SESSION_USER, conn) {
    var duplicates,count=0;
    var query,pstmt,rs,empFG = true;
     // Determine which indices are "protected" (employee ID == SESSION_USER)
    var protectedIndices = [];
    var empids = [];
    
        if((common.validateArray(oMeeting.Attendee)) && oMeeting.ISAVE === '0'){
            //Add Internal Attendee ID's in array
            empids = oMeeting.Attendee
                        .filter(function(emp) {
                            return emp.ATTEI === 24;    // keep only Internal attendees
                        })
                        .map(function(emp) {
                            return emp.MTEID;           // extract Attendee ID
                        });
        }
        if((common.validateArray(oMeeting.Subsequent)) && oMeeting.ISAVE === '0'){
            //Add Internal Subsequent person ID's in array
            for(let sub of oMeeting.Subsequent){
                if(sub.ATTEI === 24 && common.validateField(sub.MTEID)){
                    empids.push(sub.MTEID);             // extract Subsequent person ID
                }
            }
        }
        //Add Chairman ID in array
        if (oMeeting.CMNID && oMeeting.ISAVE === '0') {
            empids.push(oMeeting.CMNID);                // extract Chairman Id
        }

         // Identify protected indices
        empids.forEach(function(id, index) {
            if (id === SESSION_USER) {
                protectedIndices.push(index);
            }
        });

        var duplicates = []; // Initialize empty array to store duplicate ID's
        
        if(oMeeting.CRAPR === 0){
            // Loop through each ID and check if it appears more than once
            empids.forEach(function(id, index) {
                // If the current ID is found again later in the array
                // and it's not already in the duplicates array
                if (empids.indexOf(id) !== index && duplicates.indexOf(id) === -1) {
                    duplicates.push(id); // Add the duplicate ID
                }
            });
            
        }
        else{
            // CRAPR !== 0, session user cannot change their own index value
            for (let idx of protectedIndices) {
                if (empids[idx] !== SESSION_USER) {
                    // Session user trying to change their own entry
                    return false;
                }
            }
             // Check duplicates, skipping protected indices
            for (let index = 0; index < empids.length; index++) {
                
                if (protectedIndices.includes(index)) continue; // skip protected
    
                let id = empids[index];
                if (empids.indexOf(id) !== index && duplicates.indexOf(id) === -1) {
                    duplicates.push(id);
                }
            }
        }
       
        // Loop through each empid in the empids array
        for (var id of empids) {
            // Check if current empid is NOT present in staticEmplids
            // fetching its an ADC enmployee
    		query = 'SELECT COUNT(EMPID) FROM "ARBDR"."M_EMPDT" WHERE LOWER(EMPID) = LOWER(?) AND ISDEL = \'0\' ';
    		pstmt = conn.prepareStatement(query);
    		pstmt.setNString(1, id);
    		rs = pstmt.executeQuery();
    		if(rs.next()){
    			if(rs.getInteger(1) === 1){
    			    empFG = true;
    			}else{
    			    empFG = false;
    			    break;
    			}
    		}
    		rs.close();
            pstmt.close();
        }
        
        // If there are any duplicates, return false
        if (duplicates.length > 0 || empFG === false) {     
            return false;
        } else {
            return true; // No duplicates found
        }
}

/*********** Importing libraries End ***********************/ 

// Generate Meeting unique number 
function generateMeetingNumber(conn, oMeetingId) {
	var MeetingNumber = 0, cstmt;
	var query = 'SELECT "ARBDR".MTG_MEETING_NUM.NEXTVAL FROM DUMMY';
	var pstmt = conn.prepareStatement(query);
	var rs = pstmt.executeQuery();
	if (rs.next()) {
        MeetingNumber = rs.getInteger(1);
        // Prepare a stored procedure call to update the sequence
        cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingSortSequence\"(?,?)");
        cstmt.setInteger(1, oMeetingId);            // Set  ID
        cstmt.setInteger(2, MeetingNumber);         // Set  number
        cstmt.execute();
        return 'M-' + new Date().getFullYear() + '-' + common.lPad(MeetingNumber ,5);       //M-2025-00001
	}
}

// function to get session user data like roles, location, certificate etc
function currentUserData( conn ) {
    var currentUser = {
        "isBelong" : "False" 
    };
	var query = 
            ' SELECT TOP 1 T.LOCTN, T1.ROLE                                                                         '+                                                                  
            ' FROM "ARBDR"."M_EMPDT" T                                                                              '+
            ' INNER JOIN (                                                                                          '+                        
            '    select USRID, \'DIR\' AS ROLE from "ARBDR"."M_RLDIR" WHERE ISDEL =  \'0\' AND STATU =  \'0\' UNION '+  
            '    select USRID, \'EMP\' AS ROLE from "ARBDR"."M_RLEMP" WHERE ISDEL =  \'0\' AND STATU =  \'0\' UNION '+  
            '    select USRID, \'LDR\' AS ROLE from "ARBDR"."M_RLEXT" WHERE ISDEL =  \'0\' AND STATU =  \'0\' UNION '+  
            '    select USRID, \'MGR\' AS ROLE from "ARBDR"."M_RLMGR" WHERE ISDEL =  \'0\' AND STATU =  \'0\' UNION '+  
            '    select USRID, \'TRD\' AS ROLE from "ARBDR"."M_RLTRD" WHERE ISDEL =  \'0\' AND STATU =  \'0\'       '+      
            ' ) T1 ON LOWER( T1.USRID ) = LOWER( T.EMPID )                                                          '+                                              
            ' WHERE LOWER( T.EMPID ) = LOWER( SESSION_USER ) AND T.ISACT = \'t\'  AND T.ISDEL = \'0\'               ';
        
	var pstmt = conn.prepareStatement(query);
	var rs = pstmt.executeQuery();
	if (rs.next()) {
        currentUser.isBelong    = 'True';
        currentUser.Location    = rs.getNString(1) || '';    // location of current user
        currentUser.Rolename    = rs.getNString(2) || '';    // role of current user
	}
	return currentUser;
}


//****************************************** Function To create/ Update Meeting ********************************************  
function createUpdateMeeting(param){ 
    // variable declaration
    var after, conn, pstmt, rs, cstmt, cstmt1, cstmt2, query1, rs1, i, j, oResult; 
    var returnObj = {}, draftNumber = '', MeetingNumber='', oMeetingId;
    var ONOTID, OACTID, ANOTID = [], ASENDTO=[], AACTID=[], AATOID=[];
	try { 
	    var	oInput     = {},                                //  Input Object 
        oMeeting       = {},                                //  Meeting Object
        aAttendee      = [],                                //  Attendee Team array
        aSubsequent    = [],                                //  Sbsequent Personel Team array
        aMeetingNotes  = [],                                //  Note Arraay
        aMeetingCA     = [],                                //  Corrective action
        aStrive        = [];                                //  add strive reoprt
        
		after = param.afterTableName;
		conn = param.connection;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()){
	    
	        // Decoding AES Encoded Payload
 			oInput = JSON.parse(common.aesDecode( conn, rs.getNString(1)));
 			

			oMeeting            = oInput.Meeting;            //  Meeting Object.
		    aAttendee           = oMeeting.Attendee;         //  AttendeeTeam. 
            aSubsequent         = oMeeting.Subsequent;       //  Sbsequent Personel 
            aMeetingNotes       = oMeeting.MeetingNotes;     //  Note Personel 
            aMeetingCA          = oMeeting.MeetingCA;        //  Corrective Action
            aStrive             = oMeeting.Strive;           //  strive reoprt link

//************************************************************************************************************************ 
		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }

//************************************************************************************************************************            
            // Mandatory Condition
            if(oMeeting.ISAVE === '0'){
                var blankKeys = findBlankKeys(oInput);
                var mandotaryFields = ['METYP','METTL','MTLOC','MTGRP','ASNLC','MTSDT','MTSTM','MTEDT','MTETM','ISPER','MTAGD','MTMIT',
                                      'MTSTS','CMNNM','ATTEI'];
                for (i = 0; i < blankKeys.length; i++) {
                    if (mandotaryFields.includes(blankKeys[i])) {
                        throw common.mandatoryErrorMsg;
                    }
                }
            } 
            // fetching SESSION_USER
            var SESSION_USER;
        	var	query5 = 'SELECT LOWER(SESSION_USER) FROM DUMMY ';
        	var	pstmt5 = conn.prepareStatement(query5);
        	var	rs5 = pstmt5.executeQuery();
        		if(rs5.next()){
        			SESSION_USER = rs5.getNString(1);
        		}

//*************************************************************** Meeting Tab *************************************************************************

			cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateMeeting\"(?,?,?,?,?, ?,?,?,?,?, ?,?,?,?,?, ?,?,?,?,?, ?,?,?,?,?, ? )");
			
	        cstmt.setInteger( 1,  oMeeting.METID );		                // Meeting Unique Id(Primary Key)',                           INTEGER     
	        cstmt.setNString( 2,  oMeeting.ISAVE || '0');	            // Save Draft('0'=Submit/'1'=Draft)',                         NVARCHAR   
     	    if(common.validateField( oMeeting.METYP ) ) {
     	        cstmt.setInteger( 3,  oMeeting.METYP );		            // Meeting Type',                                             SMALLINT                              
     	    }else{
                cstmt.setNull(3);
            }
     	    if(common.validateField( oMeeting.MTLOC ) ) {
     	        cstmt.setInteger( 4,  oMeeting.MTLOC );		            // Meeting Location',                                         INTEGER                                  
     	    }else{
                cstmt.setNull(4);
            }
     	    cstmt.setNString( 5,  oMeeting.MTGRP  || '' );		        // Meeting Group',                                            NVARCHAR                              
     	    cstmt.setNString( 6,  oMeeting.ASNLC  || '' );		        // Assigned Location',                                        NVARCHAR                                  
     	    cstmt.setNString( 7,  oMeeting.METTL  || '' );		        // Meeting Title',                                            NVARCHAR                              
     	    
     	    if(common.validateField( oMeeting.MTSDT ) ) {
     	        cstmt.setNString( 8,  oMeeting.MTSDT  );		        // Meeting Start Date',                                       DATE 
     	    }else{
                cstmt.setNull(8);
            }
     	    if(common.validateField( oMeeting.MTSTM ) ) {                                 
     	        cstmt.setNString( 9,  oMeeting.MTSTM  );		        // Meeting Start Time',                                       TIME                                  
     	    }else{
                cstmt.setNull(9);
            }
     	    if(common.validateField( oMeeting.MTEDT ) ) {
     	        cstmt.setNString( 10, oMeeting.MTEDT  );		        // Meeting End Date',                                         DATE                                  
     	    }else{
                cstmt.setNull(10);
            }
     	    if(common.validateField( oMeeting.MTETM ) ) {
     	        cstmt.setNString( 11, oMeeting.MTETM  );		        // Meeting End Time',                                         TIME                                  
     	    }else{
                cstmt.setNull(11);
            }
            if(common.validateField( oMeeting.ISPER ) ) {
     	        cstmt.setInteger( 12, oMeeting.ISPER );		            // Is Meeting Chairman an Internal or External Person?',      SMALLINT                                                                      
            }else{
                cstmt.setNull(12);
            }
     	    cstmt.setNull( 13);		                                    // Are Attendees Internal or External Persons?',              SMALLINT                                                              
     	    cstmt.setNString( 14, oMeeting.MTAGD  || '' );		        // Meeting Agenda',                                           NVARCHAR                              
     	    cstmt.setNString( 15, oMeeting.MTMIT  || '' );		        // Meeting Minutes',                                          NVARCHAR                                  
     	    if(common.validateField( oMeeting.MTSTS ) ) {
     	        cstmt.setInteger( 16, oMeeting.MTSTS );	                // Meeting Status',                                           SMALLINT                              
     	    }else{
                cstmt.setNull(16);
            }
     	    cstmt.setNString( 17, oMeeting.STRIV || '' );		        // Linked Strive Reports',                                    NVARCHAR                                      
     	    cstmt.setNString( 18, oMeeting.CMNID || '' );		        // Meeting Chairman ID',                                      NVARCHAR                                      
     	    cstmt.setNString( 19, oMeeting.CMNNM || '' );		        // Meeting Chairman Name',                                    NVARCHAR                                      
     	    cstmt.setNString( 20, oMeeting.CMEML || '' );		        // Meeting Chairman Email',                                   NVARCHAR                                      
     	    cstmt.setNString( 21, oMeeting.CMPOS || '' );		        // Meeting Chairman Position',                                NVARCHAR                                          
     	    cstmt.setClob(    22, oMeeting.CMSGN  || '');		        // Meeting Chairman Signature',                               CLOB                                          
     	    if(common.validateField( oMeeting.SUBDT ) ){
     	        cstmt.setNString( 23, oMeeting.SUBDT );		            // Submit Date',                                              DATE                              
     	    }else{
                cstmt.setNull(23);
            }
            if(common.validateField( oMeeting.SUBTM ) ) {
     	        cstmt.setNString( 24, oMeeting.SUBTM );		            // Submit Time');                                             TIME                              
            }else{
                cstmt.setNull(24);
            }
            cstmt.setNString(25, oMeeting.CMCMP || '' );                //Chairman Company Name
     	    cstmt.execute();                                                                          
     	    oMeetingId = cstmt.getInteger(26);                          // OUT MEETING id	
     	    
     	    
     	// Query to find Main Page
		    query1 = ' SELECT INRID, NAME, FLAG '+ 
                     ' FROM "ARBDR"."MTG_T_STRVE" WHERE ISDEL = \'0\' AND METID = ? ';
			cstmt1 = param.connection.prepareStatement( query1 );
			cstmt1.setInteger( 1, oMeetingId );
			rs1 = cstmt1.executeQuery();
			while ( rs1.next() ) { 
	    
			    oResult = {};
				oResult.INRID = rs1.getInteger( 1 );                    // INC/RISK MNG ID
				oResult.NAME  = rs1.getNString( 2 ) || '';              // CASE NAME
				oResult.FLAG  = rs1.getInteger( 3 ) || '';              // INC-1, RISK-2, ELSE-0

                aStrive.push( oResult );
			}
   
	
		// Prepare stored procedure to create or update a case
		    var cstmtstrive = param.connection.prepareCall("CALL\"ARBDR.MTG.Procedures::prCreateStriveReport\"(?,?,?,?)");
            
            for(i = 0;i < aStrive.length; i++){
                
                cstmtstrive.setInteger(1, aStrive[i].INRID );             // INC/RISK MNG ID', 
                cstmtstrive.setInteger(2, oMeetingId );                   // foreign key
                cstmtstrive.setNString(3, aStrive[i].NAME );              // CASE NAME
                cstmtstrive.setInteger(4, aStrive[i].FLAG ||0 );          // INC-1, RISK-2, ELSE-0',
                cstmtstrive.execute();                                    
            }
    
        //check if Employee ID's Duplicate  
        if (checkDuplicateEmpIds(oMeeting, SESSION_USER, conn)){
            
            // Attendees Team
            if(common.validateArray( aAttendee )  ){
                    
                    // Procedure Called for Attendees Team
                    cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdatePersonList\"(?,?,?,?,?, ?,?,?,?,? )");
    			    for (i = 0; i < aAttendee.length; i++){
        
    			        cstmt.setInteger( 1, aAttendee[i].MTPID );	             // Meeting person Unique Id(Primary Key)',
    			        cstmt.setInteger( 2, oMeetingId );           	         // Meeting ID(Foreign Key)',
    			        cstmt.setNString( 3, aAttendee[i].MTPNM || '' );	     // Meeting Person Name',
    			        cstmt.setNString( 4, aAttendee[i].MTEID || '' );	     // Meeting Person Badge Number',
    			        cstmt.setNString( 5, aAttendee[i].MTPOS || '' );	     // Meeting Person Position',
    			        cstmt.setNString( 6, aAttendee[i].MPCOM || '' );	     // Meeting Person Company',
    			        cstmt.setNString( 7, aAttendee[i].MPEML || '' );	     // Meeting Person Email',
    			        cstmt.setNString( 8, aAttendee[i].MPSGN || '' );	     // Meeting Person Signature',
    			        cstmt.setNString( 9, '1' );	                             // Is Meeting Attendees-1/Subsequent Personnel-2/ Else-0', 
    			        cstmt.setInteger( 10, aAttendee[i].ATTEI );              // Attendees Internal(24) or External(25) Persons'
                        cstmt.execute();
    			    }
            }   
            
        // Subsequent Team
            if(common.validateArray( aSubsequent )  ){
   
                // Procedure Called for Subsequent Team
                cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdatePersonList\"(?,?,?,?,?, ?,?,?,?,? )");
			    for (i = 0; i < aSubsequent.length; i++){
    
			        cstmt.setInteger( 1, aSubsequent[i].MTPID );	        // Meeting person Unique Id(Primary Key)',
			        cstmt.setInteger( 2, oMeetingId );           	        // Meeting ID(Foreign Key)',
			        cstmt.setNString( 3, aSubsequent[i].MTPNM || '' );	    // Meeting Person Name',
			        cstmt.setNString( 4, aSubsequent[i].MTEID || '' );	    // Meeting Person Badge Number',
			        cstmt.setNString( 5, aSubsequent[i].MTPOS || '' );	    // Meeting Person Position',
			        cstmt.setNString( 6, aSubsequent[i].MPCOM || '' );	    // Meeting Person Company',
			        cstmt.setNString( 7, aSubsequent[i].MPEML || '' );	    // Meeting Person Email',
			        cstmt.setNString( 8, aSubsequent[i].MPSGN || '' );	    // Meeting Person Signature',
			        cstmt.setNString( 9, '2' );	                            // Is Meeting Attendees-1/Subsequent Personnel-2/ Else-0',
			        if(common.validateField( aSubsequent[i].ATTEI  ) ) {
         	        cstmt.setInteger( 10,  aSubsequent[i].ATTEI  );		            // Meeting Type',                                             SMALLINT                              
             	    }else{
                        cstmt.setNull(10);
                    }
                    cstmt.execute();
			    }
            }  
        }
        else{
            throw 'Duplicate Employee IDs Found';
        }

//********************************************************** Notes Tab ***********************************************************        
           //CALLNG PROCEDURES FOR NOTES 
  
            if(common.validateArray( aMeetingNotes )  ){
    		    
    		    cstmt1 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateNotes\"(?,?,?,?,?,?,?)"); 
    		    cstmt2 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateNotesSendTo\"(?,?,?,?,?,?)"); 
    		    var ONTSID;
    		    for (i = 0; i < aMeetingNotes.length; i++){
    		        
        		    cstmt1.setInteger(1, aMeetingNotes[i].NOTID);           // Meeting Notes Unique Id
        		    cstmt1.setInteger(2, oMeetingId);                       // Meeting ID
        		    if(aMeetingNotes[i].NOTBY.toLowerCase() === SESSION_USER){
        		        cstmt1.setNString(3, aMeetingNotes[i].NOTBY);           // Note By ID
        		    }
        		    else{
        		        throw "Session user does not match Created By";
        		    }
        		   
        		    cstmt1.setDate(4,    aMeetingNotes[i].SUBDT);           // Notes Submission Date
        		    cstmt1.setNString(5, aMeetingNotes[i].SNDTO);           // Notes Send To (ID)
        		    cstmt1.setNString(6, aMeetingNotes[i].NOTDS);           // Notes Description
        		    cstmt1.execute();
        		    ONOTID = cstmt1.getInteger(7);                          // Output Notes Id
   
   		    
        		    for (let k= 0; k < aMeetingNotes[i].MeetingNotesSendTo.length; k++){
        		    
        		        cstmt2.setInteger( 1, aMeetingNotes[i].MeetingNotesSendTo[k].NTSID );    // Notes tab send to Primary Key'                                                     
                        cstmt2.setInteger( 2, ONOTID );                                          // Meeting Notes (Foreign Key)             
                        cstmt2.setInteger( 3, oMeetingId );                                      // Meeting ID(Foreign Key)                 
                        cstmt2.setNString( 4, aMeetingNotes[i].MeetingNotesSendTo[k].USRID );    // Send to employee Id                                                     
                        cstmt2.setNString( 5, aMeetingNotes[i].MeetingNotesSendTo[k].SNDEM );    // Send to email id
                        cstmt2.execute();
                        ONTSID = cstmt2.getInteger(6);
    
                        ANOTID.push({
                            ANOTID: ONOTID,
                            ASENDTO: aMeetingNotes[i].MeetingNotesSendTo[k].USRID,
                            NTSID: ONTSID
                        });
        		    }
		        }
            }
    

//**************************************************** Corrective Action Tab **********************************************************      
            //CALLNG PROCEDURES FOR Correctve ACtions 
        
		    if(Object.keys( aMeetingCA ).length !== 0){
		    
    		    cstmt2 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::PrCreateUpdateCorrectiveAction\"(?,?,?,?,?,?,?,?,?,?,?,?)"); 
    		  
    		    for (i = 0; i < aMeetingCA.length; i++){
        		    cstmt2.setInteger(1,  aMeetingCA[i].ACTID);             // Meeting CA Unique Id
        		    cstmt2.setInteger(2,  oMeetingId);                      // Meeting ID
        		    cstmt2.setInteger(3,  aMeetingCA[i].SVRTY);             // severity
        		    cstmt2.setNString(4,  aMeetingCA[i].LGRP);              // Group
        		    cstmt2.setNString(5,  aMeetingCA[i].LOCTN);             // Location
        		    if(aMeetingCA[i].ACRBY.toLowerCase() === SESSION_USER){
        		         cstmt2.setNString(6,  aMeetingCA[i].ACRBY);             // CA Created by
        		    }
        		    else{
        		        throw "Session user does not match Created By";
        		    }
        		    cstmt2.setDate(7,     aMeetingCA[i].ACRDT);             // CA Created date
        		    cstmt2.setDate(8,     aMeetingCA[i].DUEDT);             // due daet
        		    cstmt2.setNString(9,  aMeetingCA[i].ATOID);             // Assigned To(ID)
        		    cstmt2.setNString(10, aMeetingCA[i].ACTRQ);             // Action Required
        		    cstmt2.setInteger(11, aMeetingCA[i].STATS);             // status
        		    cstmt2.execute();
        		    OACTID = cstmt2.getInteger(12);                         // Output CA Id
 
                    AACTID.push({
                        AACTID: OACTID,
                        AATOID: aMeetingCA[i].ATOID
                    });
                    
                    // Schedulling job for CA created/ update email
                    if ( aMeetingCA[i].STATS != 28 && aMeetingCA[i].STATS != 29  )  {
        	            var result = common.scheduleJob( conn, OACTID )
        		    }
	                
    		     }
    		}

		    
		    
//************************************************************************************************************************ 		    
        // generating Meeting_Name/ draft number    
            if( oMeeting.ISAVE === '0' && oMeeting.CRAPR === 0 ){                   //  CRAPR === 0 : Submitting from Create || 1 : from portal
                MeetingNumber = generateMeetingNumber( conn, oMeetingId );
                cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingNumber\"( ?,? )");
                cstmt.setInteger( 1, oMeetingId);                                   // Meeting Id 
                cstmt.setNString( 2, MeetingNumber);                                // Meeting Number
                cstmt.execute(); 
            }
            else if( oMeeting.ISAVE === '1' && oMeeting.CRAPR === 0 ){
                draftNumber = 'D-'  + new Date().getFullYear() + '-' + common.lPad( oMeetingId , 5 );
                cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingNumber\"( ?,? )");
                cstmt.setInteger( 1, oMeetingId);                                   // Meeting Id 
                cstmt.setNString( 2, draftNumber);                                  // draft Number
                cstmt.execute(); 
            }
 
//************************************************************************************************************************ 		    
        // Attachment Path creation   	      
    	    // Logic To Fetch Attachment Path Using Created Date of the Meeting
    	    var Year = '', AttachmentPath = '';
    	    var query = ' SELECT YEAR(CRTDT), ATTFP FROM "ARBDR"."MTG_T_METDT" WHERE METID = ? ';
    	    var pstmt1 = conn.prepareStatement(query);
    	    pstmt1.setInteger( 1, oMeetingId );                                     // Meeting Id 
    	    rs1 = pstmt1.executeQuery();
    	    while(rs1.next()){
    	        Year = rs1.getNString(1);                                           // Year
    	        AttachmentPath = rs1.getNString(2);                                 // Attachment Path
    	    }
    	    var folderpath = Year + "/";
    	    var filename =  "MET_" + oMeetingId.toString();
    	    
    	    if( oMeeting.METID === 0 ) {    
	            
	            fpath.createCMISFolder(folderpath, filename);
	        
    	        //Procedure for updating the Meeting Folder Path
		        cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingFolderPath\"(?,?)");
		        cstmt.setInteger(1, oMeetingId );                                   // Meeting Id
		        cstmt.setNString(2, folderpath + filename );                        // AttachmentPath
		        cstmt.execute();
	        
		        AttachmentPath = folderpath + filename;
            } 
    	    
//****************************************************** Create Summary ******************************************************************
    	 
    	    var SummaryID = 0;
	        var summaryObj = {
		        METID: oMeetingId,                                                  // Operation Id To create Summary
		        DOCID: null,                                                        // Document Id
		        conn: conn,                                                         // Connection 
		        TABNM: '',                                                          // Tab name 
		        DESCR: '',                                                          // Description 
		        TABAR: '',                                                          // Tab name -Arabic
			    DESAR: '',                                                          // Description -Arabic
		        SUBDT: oMeeting.SUBDT,                                              // Submitted Date 
		        SUBTM: oMeeting.SUBTM,                                              // Submitted Time
		        NOTES: ''                                                           // Notes
	        };
	        //Summary for meeting create from intake
		    if( oMeeting.ISAVE === '0' && oMeeting.CRAPR === 0 ){                   // CRAPR === 0 : Submitting from intake || 1 : from portal
    	        summaryObj.TABNM = constant.MeetingConstant.TabMeeting;
    	        summaryObj.TABAR = constant.MeetingConstant.TabMeetingArabic;
    	        summaryObj.DESCR = constant.MeetingConstant.CreateMeeting ;
		        summaryObj.DESAR = constant.MeetingConstant.CreateMeetingArabic ;
		        SummaryID = common.createSummary(summaryObj);
		    }
		    //Summary for meeting update from portal
		    else if( oMeeting.ISAVE === '0' && oMeeting.CRAPR === 1 && oMeeting.TABFG === 1){   // TABFG === 1 : Meeting Details / 2 : Notes / 3: Attachments / 4: Corrective Action
		        summaryObj.TABNM = constant.MeetingConstant.TabMeeting;
    	        summaryObj.TABAR = constant.MeetingConstant.TabMeetingArabic;
		        summaryObj.DESCR = constant.MeetingConstant.UpdateMeeting;
		        summaryObj.DESAR = constant.MeetingConstant.UpdateMeetingArabic;
		        SummaryID = common.createSummary(summaryObj);
		    }
		    //Summary for Attachment
		    else if( oMeeting.ISAVE === '0' && oMeeting.CRAPR === 1 && oMeeting.TABFG === 3){   // TABFG === 1 : Meeting Details / 2 : Notes / 3: Attachments / 4: Corrective Action
		        summaryObj.TABNM = constant.MeetingConstant.TabAttachments;
    	        summaryObj.TABAR = constant.MeetingConstant.TabAttachmentsArabic;
		        summaryObj.DESCR = constant.MeetingConstant.UpdateAttachments;
		        summaryObj.DESAR = constant.MeetingConstant.UpdateAttachmentsArabic;
		        SummaryID = common.createSummary(summaryObj);
		    }
		   //Summary for Notes
		    for (i = 0; i < aMeetingNotes.length; i++){
		        if(aMeetingNotes[i].NOTID === 0 && oMeeting.CRAPR === 1 ){
		            summaryObj.TABNM = constant.MeetingConstant.TabNotes;
    	            summaryObj.TABAR = constant.MeetingConstant.TabNotesArabic;
		            summaryObj.DESCR = constant.MeetingConstant.CreateNotes;
    		        summaryObj.DESAR = constant.MeetingConstant.CreateNotesArabic;
    		        SummaryID = common.createSummary(summaryObj);
		        }
		        else if(aMeetingNotes[i].NOTID !== 0 && oMeeting.CRAPR === 1 ){
		            summaryObj.TABNM = constant.MeetingConstant.TabNotes;
    	            summaryObj.TABAR = constant.MeetingConstant.TabNotesArabic;
		            summaryObj.DESCR = constant.MeetingConstant.UpdateNotes;
    		        summaryObj.DESAR = constant.MeetingConstant.UpdateNotesArabic;
    		        SummaryID = common.createSummary(summaryObj);
		        }
		    }
		  //Summary for Corrective actions
		    for (i = 0; i < aMeetingCA.length; i++){
		        if( aMeetingCA[i].ACTID === 0 && oMeeting.CRAPR === 1 ){
		            summaryObj.TABNM = constant.MeetingConstant.TabCorrectiveActions;
    	            summaryObj.TABAR = constant.MeetingConstant.TabCorrectiveActionsArabic;
		            summaryObj.DESCR = constant.MeetingConstant.CreateCorrectiveAction;
    		        summaryObj.DESAR = constant.MeetingConstant.CreateCorrectiveActionArabic;
    		        SummaryID = common.createSummary(summaryObj);
		        }
		        else if( aMeetingCA[i].ACTID !== 0 && oMeeting.CRAPR === 1 ){
		            summaryObj.TABNM = constant.MeetingConstant.TabCorrectiveActions;
    	            summaryObj.TABAR = constant.MeetingConstant.TabCorrectiveActionsArabic;
		            summaryObj.DESCR = constant.MeetingConstant.UpdateCorrectiveAction;
    		        summaryObj.DESAR = constant.MeetingConstant.UpdateMeetingArabic;
    		        SummaryID = common.createSummary(summaryObj);
		        }
		    }
		   
    		        
//************************************************************************************************************************	
	    // Audit log
		    common.createAuditLog(
		        constant.MeetingConstant.ApplicationName, 
		        oMeetingId, 
		        constant.MeetingConstant.ServicePath,
			    constant.MeetingConstant.TabMeeting, 
			    oInput, 
			    param
			);

//************************************************************************************************************************
	        returnObj = {
				"oMeetingId"     : oMeetingId,
				"MeetingNumber"  : oMeeting.ISAVE === '0' ? MeetingNumber : draftNumber  ,
				"AttachmentPath" : AttachmentPath,
				"SummaryID"      : SummaryID,
				"Payload"        : oInput
			}; 
			if (ANOTID !== null && ANOTID !== undefined) {
                returnObj.ANOTID = ANOTID;
            }
			if (AACTID !== null && AACTID !== undefined) {
                returnObj.AACTID = AACTID;
            }      
            
			pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
			pstmt.setNString(1, JSON.stringify(returnObj));
			pstmt.executeUpdate();
        }
        
	} catch (e) {
	    var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': createUpdateMeeting',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : oMeeting.METID || 0
		};
		common.dbErrorLog(obj);
     
        throw ErrorMsg;
	}
} 


//*********************************************** Function To Delete Row ************************************************
function DeleteAllTypes(param) {
    // variable declaration
	var cstmt, pstmt, after, rs, oInput, returnobj, aDeleteAll = [], UNIQUEID, conn, query,
	    CreatedBy = '', Attendee = '', Chairman = '';
        
	try {
		after = param.afterTableName;
		conn = param.connection;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload
            oInput = JSON.parse(common.aesDecode( conn, rs.getNString(1)));

			aDeleteAll = oInput.DeleteAll;
 

		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }
            
            // fetching SESSION_USER
            var SESSION_USER;
        	var	query5 = 'SELECT LOWER(SESSION_USER) FROM DUMMY ';
        	var	pstmt5 = conn.prepareStatement(query5);
        	var	rs5 = pstmt5.executeQuery();
    		if(rs5.next()){
    			SESSION_USER = rs5.getNString(1);
    		}
    		
    		//Restrict user if he try to delete a draft in which he is not present 
    		if(aDeleteAll.DELETETYPE === 'IsDrafted'){
        		var query1 =    '  SELECT LOWER(T.CRTBY), LOWER(T.CMNID), LOWER(T2.MTEID)                                               '+
                                '  FROM "ARBDR"."MTG_T_METDT" T                                                                         '+
                                '  LEFT JOIN "ARBDR"."MTG_T_PERDT" T2 ON T.METID = T2.METID AND T2.ISASP = \'1\' AND T2.ISDEL = \'0\'   '+
                                '  WHERE T.METID = ? AND T.ISAVE = \'1\' AND T.ISDEL = \'0\'                                            ';
        	    var pstmt1 = conn.prepareStatement(query1);
        	        pstmt1.setInteger( 1, aDeleteAll.UNIQUEID);                                     // Meeting Id 
        	    var rs1 = pstmt1.executeQuery();
        	    if(rs1.next()){
        	        CreatedBy   = rs1.getNString(1) || '';                                  //Created by ID
        	        Chairman    = rs1.getNString(2) || '';                                  //Chairman ID
        	        Attendee    = rs1.getNString(3) || '';                                  //Attendee ID
        	    }
        	    
        	    var isAuthorized =  (CreatedBy && CreatedBy === SESSION_USER) ||
                                    (Chairman  && Chairman  === SESSION_USER) ||
                                    (Attendee  && Attendee  === SESSION_USER);
                
                //throw error if user is not found as Creater, Chairman & Attendee
                if (!isAuthorized) {
                    throw 'User is not authorised to delete draft';
                }
		    }
		    
//************************************************************************************************************************ 
        // Procedure call for delete items
			cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateDeleteMeeting\"(?,?)");
			cstmt.setInteger(1, aDeleteAll.UNIQUEID);       // Primary Key of that row
			cstmt.setNString(2, aDeleteAll.DELETETYPE);     // Category 
			cstmt.execute();
			
		}
		
	
		// Create Summary
		var SummaryID = 0;
	    var summaryObj = {
		    METID: aDeleteAll.METID || 0,                   // Meeting Id To create Summary
		    DOCID: null,                                    // Document Id
		    conn: conn,                                     // Connection 
		    TABNM: '',                                      // Tab name 
		    DESCR: '',                                      // Description 
		    TABAR: '',                                      // Tab Name Arabic
            DESAR: '',
		    SUBDT: aDeleteAll.SUBDT,                        // Submitted Date 
		    SUBTM: aDeleteAll.SUBTM,                        // Submitted Time
		    NOTES: ''
	    };
	    // Create Summary 
		switch( aDeleteAll.DELETETYPE ) {
		   
		    case 'Attendee':
		        summaryObj.TABNM = constant.MeetingConstant.TabMeeting ;
		        summaryObj.TABAR = constant.MeetingConstant.TabMeetingArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.AttendeeDeleted ;
		        summaryObj.DESAR = constant.MeetingConstant.AttendeeDeletedArabic ;
                break;
            case 'Subsequent':
		        summaryObj.TABNM = constant.MeetingConstant.TabMeeting ;
		        summaryObj.TABAR = constant.MeetingConstant.TabMeetingArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.SubsequentPersonDeleted ;
		        summaryObj.DESAR = constant.MeetingConstant.SubsequentPersonDeletedArabic ;
                break;
            case 'Notes':
		        summaryObj.TABNM = constant.MeetingConstant.TabNotes ;
		        summaryObj.TABAR = constant.MeetingConstant.TabNotesArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.DeleteNotes ;
		        summaryObj.DESAR = constant.MeetingConstant.DeleteNotesArabic ;
                break;
            case 'NotesSendTo':
		        summaryObj.TABNM = constant.MeetingConstant.TabNotes ;
		        summaryObj.TABAR = constant.MeetingConstant.TabNotesArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.NotesSendToDeleted ;
		        summaryObj.DESAR = constant.MeetingConstant.AttendeeDeletedArabic ;
                break;
            case 'CAction':
		        summaryObj.TABNM = constant.MeetingConstant.TabCorrectiveActions ;
		        summaryObj.TABAR = constant.MeetingConstant.TabCorrectiveActionsArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.DeleteCorrectiveAction ;
		        summaryObj.DESAR = constant.MeetingConstant.DeleteCorrectiveActionArabic ;
                break;
            case 'AttachmentTB':
		        summaryObj.TABNM = constant.MeetingConstant.TabAttachments ;
		        summaryObj.TABAR = constant.MeetingConstant.TabAttachmentsArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.DeleteAttachments ;
		        summaryObj.DESAR = constant.MeetingConstant.DeleteAttachmentsArabic ;
                break;
            case 'Attachment':
		        summaryObj.TABNM = constant.MeetingConstant.TabAttachments ;
		        summaryObj.TABAR = constant.MeetingConstant.TabAttachmentsArabic ;
		        summaryObj.DESCR = constant.MeetingConstant.AttachmentDeleted ;
		        summaryObj.DESAR = constant.MeetingConstant.AttachmentDeletedrabic ;
                break;
		}
		var METID = aDeleteAll.METID || 0;
		var isSave = '1';
		query = 'SELECT ISAVE FROM "ARBDR"."MTG_T_METDT" WHERE METID = ? ';
	    pstmt = conn.prepareStatement(query);
	    pstmt.setInteger(1, METID );
	    rs = pstmt.executeQuery();
	    if (rs.next()) {
            isSave = rs.getNString(1);
	    }
		if( isSave === '0' ) {
    	    SummaryID = common.createSummary(summaryObj);
		}
		    
		    // Procedure call for update Delete summary id
			cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateDeleteSummaryID\"(?,?,?)");
			cstmt.setInteger(1, aDeleteAll.UNIQUEID);       // Primary Key of that row
			cstmt.setNString(2, aDeleteAll.DELETETYPE);     // Category 
			cstmt.setInteger(3, SummaryID);                 // Delete Summary Id
			cstmt.execute();
		    
		

	    // Audit log
	    common.createAuditLog(
	        constant.MeetingConstant.ApplicationName, 
	        aDeleteAll.METID || 0, 
	        constant.MeetingConstant.ServicePath + ': DeleteAllTypes',
		    'DeleteAllTypes', 
		    oInput, 
		    param
		);		

		returnobj = {
			"Success": "Deleted successfully",
			"METID"  : aDeleteAll.METID || 0,
			"Summary Id" : SummaryID
		};
		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');  // Updated record's TECHAUDITID as Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute();    // Execute Statement

	} catch (e) {
	    var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': DeleteAllTypes',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : aDeleteAll.METID || 0
		};
		common.dbErrorLog(obj); 
        throw ErrorMsg;
    
	}
}


//*********************************************** Create Attachment ****************************************************  
function createAttachment(param) {
    // variable declaration
	var cstmt, cstmt1, pstmt, after, rs, returnobj, MeetingId, oATTID, conn, i, CRAPR = -1;
	try {
	    var oInput, Attachment; 
		after = param.afterTableName;
		conn = param.connection;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload
		    oInput = JSON.parse(common.aesDecode( conn, rs.getNString(1)));
		  //  oInput = JSON.parse(rs.getNString(1));
		

			Attachment          = oInput.Attachment || [];
			CRAPR               = oInput.CRAPR;
		    
		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }
            

  	       // fetching SESSION_USER
            var SESSION_USER;
        	var	query5 = 'SELECT LOWER(SESSION_USER) FROM DUMMY ';
        	var	pstmt5 = conn.prepareStatement(query5);
        	var	rs5 = pstmt5.executeQuery();
        		if(rs5.next()){
        			SESSION_USER = rs5.getNString(1);
        		}

  			
//************************************************************************************************************************   			
        	// Procedure for inserting records
        	cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateMeetingAttachment\"( ?,?,?,?,?, ?,?,?,?,? )");
            cstmt1 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateAttachment\"( ?,?,?,?,?, ?,?,? )");
            
            if( Attachment.length > 0 ){
                
                for ( let i = 0; i < Attachment.length; i++) {
                    oATTID = 0;
                	MeetingId = Attachment[0].METID;
    
                	cstmt.setInteger( 1, Attachment[i].MATID || 0 );	                    // Meeting Attachment ID( Primary Key )',
                	cstmt.setInteger( 2, Attachment[i].METID || 0 );	                    // Meeting ID(Foreign Key)',
                	cstmt.setNString( 3, Attachment[i].TITLE || '');	                    // File Title',
                	if(Attachment[i].UPDBY.toLowerCase() === SESSION_USER){
        		      	cstmt.setNString( 4, Attachment[i].UPDBY || '');                    // Updated By',
        		    }
        		    else{
        		        throw "Session user does not match Created By";
        		    }
                	if(common.validateField(Attachment[i].UPDDT)){
                	    cstmt.setNString( 5, Attachment[i].UPDDT || '');                    // Updated Date',
                	}else{
                        cstmt.setNull(5);
                    }
                	cstmt.setNString( 6, Attachment[i].DESC || '');	                        // Description ',
                	if(common.validateField(Attachment[i].SUBDT)){
                	    cstmt.setNString( 7, Attachment[i].SUBDT || '');                    // Submit date (Browser )',
                	}else{
                        cstmt.setNull(7);
                    }
                	if(common.validateField(Attachment[i].SUBTM)){
                	    cstmt.setNString( 8, Attachment[i].SUBTM || '');                    // Submit time (Browser )',
                	}else{
                        cstmt.setNull(8);
                    }
                    cstmt.setNString( 9, Attachment[i].ATTYP || '');                        // Attachment Type,
                    cstmt.execute();
                	oATTID = cstmt.getInteger(10);
                	var SUBDT= Attachment[0].SUBDT || '';                                   // Submitted Date 
        		    var SUBTM= Attachment[0].SUBTM || '' ;     
                	
                	for( let j=0; j<Attachment[i].AttachDoc.length; j++){
                	    cstmt1.setInteger( 1, Attachment[i].AttachDoc[j].ATTID || 0 );      // Attachment Unique Id( Primary Key )',
                	    cstmt1.setInteger( 2, oATTID ); 	                                // Meeting Attachment ID( Foreign key )',
                	    cstmt1.setInteger( 3, Attachment[i].METID || 0 ); 	                // Meeting ID(Foreign Key)',
                	    if( CRAPR === 1){                                                       // CRAPR === 0 : Submitting from intake || 1 : from portal
                	        if(common.validateField( Attachment[i].AttachDoc[j].CSUMID )){
                    	        cstmt1.setInteger( 4, Attachment[i].AttachDoc[j].CSUMID );      // Create summary id(Foreign Key)',
                    	    }else{
                                cstmt1.setNull(4);
                            } 
                	    }else{
                	         cstmt1.setNull(4);
                	    }        	    
                	    if(common.validateField( Attachment[i].AttachDoc[j].DSUMID )){
                	        cstmt1.setInteger( 5, Attachment[i].AttachDoc[j].DSUMID );      // Delete summary id(Foreign Key)',
                	    }else{
                            cstmt1.setNull(5);
                        }
                	    cstmt1.setNString( 6, Attachment[i].AttachDoc[j].ATTNM || '');      // Attachment Name',
                	    cstmt1.setNString( 7, Attachment[i].AttachDoc[j].OBJID || '');      // Object ID/CMSID',
                	    cstmt1.setNString( 8, 'Attachment' ); 	                            // Tab name',
                        cstmt1.execute();
                	}
                }
    	       
            }   
		    
			// Audit log
		    common.createAuditLog(
		        constant.MeetingConstant.ApplicationName, 
		        MeetingId, 
		        constant.MeetingConstant.ServicePath + ': createAttachment',
			    constant.MeetingConstant.TabAttachments, 
			    oInput, 
			    param
			);
		}
		
		returnobj = {
			"Success"   : "Attachment added successfully"

		};
		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');  // Updated record as Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute();        // Execute Statement

	} catch (e) {
	    var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': createAttachment',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : MeetingId || 0
		};
		common.dbErrorLog(obj);
         throw ErrorMsg;
      
	}
}

//****************************************** Function for Reopen Meeting ********************************************
function reopenMeeting(param){
    // variable declaration
	var cstmt, pstmt, after, rs, oInput, returnObj, MeetingId=0, conn, query, oReopen, STATS=0  ;
        
	try {
		after = param.afterTableName;
		conn = param.connection;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		  
		    // Decoding AES Encoded Payload
 			oInput = JSON.parse(common.aesDecode( conn, rs.getNString(1)));
			oReopen = oInput.Reopen;
			
			// Function call for audit log rate limit 
            if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }
			
			
//************************************************************************************************************************ 
      		// Query to get meeting status
			query = 'SELECT MTSTS FROM "ARBDR"."MTG_T_METDT" WHERE METID = ? AND ISDEL=\'0\' AND ISAVE = \'0\'';
			pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, oReopen.METID );                                   // Paramter Meeting Id
    		rs = pstmt.executeQuery();
    		if(rs.next()){
    		    STATS =  rs.getInteger(1) ;
    		}
    		
    		if(STATS === 2){                                                        // 2 = Close
    			cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingStatus\"(?)"); 
    			cstmt.setInteger(1, oReopen.METID );
    	        cstmt.execute();
    	        
    	        MeetingId = oReopen.METID;                                          //Meeting Id from Payload
    		} else {
    		    throw "Status should be close";
    		}
    		
		// Create Summary
	        var summaryObj = {
		        METID: MeetingId,                                                   // Meeting Id To create Summary
		        DOCID: null,                                                        // Document Id
		        conn: conn,                                                         // Connection 
		        TABNM: constant.MeetingConstant.TabMeeting,                         // Tab name 
		        DESCR: constant.MeetingConstant.ReopenMeeting,                      // Description 
		        TABAR: constant.MeetingConstant.TabMeetingArabic,                   // Tab name -Arabic
			    DESAR: constant.MeetingConstant.ReopenMeetingArabic,                // Description -Arabic
		        SUBDT: oReopen.SUBDT,                                               // Submitted Date 
		        SUBTM: oReopen.SUBTM,                                               // Submitted Time
		        NOTES: ''                                                           // Notes
	        };
			var SummaryID = common.createSummary(summaryObj) || 0;
			
			
	    // Audit log
		    common.createAuditLog(
		        constant.MeetingConstant.ApplicationName, 
		        MeetingId, 
		        constant.MeetingConstant.ServicePath,
			    constant.MeetingConstant.TabMeeting, 
			    oInput, 
			    param
			);

	        returnObj = {
				"oMeetingId"     : MeetingId,
				"SummaryID"      : SummaryID,
				"Payload"        : oInput
			}; 
			pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');  //Update record as SummaryID SUccess
			pstmt.setNString(1, JSON.stringify(returnObj));
			pstmt.executeUpdate();
		}
	}catch (e) {
	    var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': reopenMeeting',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : MeetingId || 0
		};
		common.dbErrorLog(obj);
        throw ErrorMsg; 
	}
}

/*************************************************** EMAILS **********************************************************/

//Email when Meeting is Created
function emailCreateMeeting(param) {
    // variable declaration
	var query, pstmt, after, rs, oInput, returnobj, conn, sendEmail;
    var EmailSubject, EmailBody, TO = [], CC = [], ATTACHMENTS = [], obj, EmailDetails, Link, MEETINGSUBJECT, MEETINGAGENDA, MOM;
    var OriginatorId, OriginatorMail, METNM;
    
	try {
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload
            oInput = JSON.parse(common.aesDecode(conn, rs.getNString(1)));
            sendEmail = oInput.SendEmail;


		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }
            
//************************************************************************************************************************ 
            //Query to find Meeting detail for Mail        
            query = ' SELECT DISTINCT T.METNM, T.METTL, T.MTAGD, T.MTMIT ,M2.EMPID,M2.EMAIL AS EMAILID                              '+
                    ' FROM "ARBDR"."MTG_T_METDT" T                                                                                  '+
                    ' LEFT JOIN "ARBDR"."MTG_T_PERDT" T2 ON  T.METID = T2.METID AND T2.ISASP = \'1\' AND T2.ISDEL = \'0\'           '+
                    ' LEFT JOIN "ARBDR"."M_EMPDT" M2 ON LOWER( M2.EMPID) IN (LOWER(  T2.MTEID ),LOWER(T.CMNID)) AND M2.ISDEL= \'0\' '+
                    ' WHERE T.METID = ? AND T.ISDEL = \'0\' AND T.ISAVE = \'0\'                                                     ';
    		pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, sendEmail.METID );                      // Paramter meeting Id
    		rs = pstmt.executeQuery();
    		while (rs.next()) {
    		    
    		    TO = [];
    			METNM           = rs.getNString(1) || '';               // Meeting number
    			MEETINGSUBJECT  = rs.getNString(2) || '';               // meeting subject
    			MEETINGAGENDA   = rs.getNString(3) || '';               // meeting agenda
    			MOM             = rs.getNString(4) || '';               // mom
    			OriginatorId    = rs.getNString(5) || '';               // originator ID
    		    OriginatorMail  = rs.getNString(6) || '';               // orginator email
    		    
        		TO.push( OriginatorMail );
                
                // Fetching Email Template 
        		EmailDetails = EmailCommon.getEmailTemplate( { conn: conn, SEQID: 1 } );
        		
        		// Creating link for portal
                Link = common.GetPortalLink( OriginatorId, sendEmail.METID, conn );
        		
        		if( Object.keys(EmailDetails).length !== 0 ) {
            		
            		EmailSubject = EmailDetails.Subject;
            		EmailBody = EmailDetails.Body;
            		EmailBody = EmailCommon.replaceAll( EmailBody, '#LINK', Link );
            		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGNO', METNM );
            		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGSUBJECT', MEETINGSUBJECT );
            		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGAGENDA', MEETINGAGENDA );
            		EmailBody = EmailCommon.replaceAll( EmailBody, '#MOM', MOM );
    		    
        		    //function call to send mail
            		var result = CPIEmailNotification.sendEmail(conn, TO, CC, EmailSubject, EmailBody, ATTACHMENTS);
    
                    // Email Audit log
                    var eObj = {
                        "conn"   : conn,
            	        "TO"     : TO,                                  // Send To', 
            	        "CC"     : CC,                                  // CC', 
            	        "SEQID"  : 1,                                   // Email Template Sequence ID',
            	        "SUBJT"  : EmailSubject,                        // Subject', 
            	        "EMLBD"  : EmailBody,                           // Email Body', 
            	        "APPNM"  : "Meeting",                           // Application name', 
            	        "SRVNM"  : "emailCreateMeeting",                // Service Name', 
            	        "STATS"  : result || '',                        // Status- ACTIVCE INACTIVE', 
            	        "ERRMSG" : "",                                  // Error message', 
            	        "REFID"  : sendEmail.METID                      // Reference Meeting id: FOREIGN KEY',
                	};
                    EmailCommon.CreateEmailAuditLog( eObj );
    	        }
            }    
		}
		
		returnobj = {
			"Success": "Email Success"
		};
		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? '); // Updated record as Email Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute(); // Execute Statement

	} catch (e) {
	    obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': emailCreateMeeting',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : sendEmail.METID || 0
		};
		common.dbErrorLog(obj);
        throw ErrorMsg; 
	}
}

//Email when notes send to assign
function emailMeetingNoteSendTo(param){
    // variable declaration
	var query, query2, pstmt, pstmt2, after, rs, rs2, oInput, returnobj, conn, sendEmail;
    var EmailSubject, EmailBody, TO = [] , CC = [], ATTACHMENTS = [], obj, EmailDetails, Link , MEETINGSUBJECT, MEETINGAGENDA, MOM, NOTEDISCRIPTION, j;
    var OriginatorId , METNM, METID;
    
    try {
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();
		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload
            oInput = JSON.parse(common.aesDecode(conn, rs.getNString(1)));
            sendEmail = oInput.SendEmail;

		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }

//************************************************************************************************************************ 
            //Query to find Meeting detail for Mail
            query = ' SELECT T.METNM, T.METTL, T.MTAGD, T.MTMIT, N.NOTDS, N.METID                                                   '+
                    ' FROM "ARBDR"."MTG_T_NOTES" N                                                                                  '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" T ON LOWER(N.METID) = LOWER(T.METID) AND T.ISDEL =\'0\' AND T.ISAVE = \'0\'  '+
                    ' WHERE N.NOTID = ? AND N.ISDEL = \'0\'                                                                         ';
            pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, sendEmail.NOTID );                  // Paramter Note Id
    		rs = pstmt.executeQuery();
    		if(rs.next()){
    		    
    		    METNM            = rs.getNString(1) || '';          // meeting number
    		    MEETINGSUBJECT   = rs.getNString(2) || '';          // meeting subject
    		    MEETINGAGENDA    = rs.getNString(3) || '';          // meeting agenda
    		    MOM              = rs.getNString(4) || '';          // mom
    		    NOTEDISCRIPTION  = rs.getNString(5) || '';          // notes
    		    METID            = rs.getInteger(6) ;               // meeting id
    		    
    		    
    		    // Query to get notes creator id
    		    query2 = 'SELECT USRID, SNDEM FROM "ARBDR"."MTG_T_NTSND" WHERE NOTID = ? AND NTSID = ? AND ISDEL = \'0\' ';
    		    pstmt2 = conn.prepareStatement(query2);
    		    pstmt2.setInteger(1, sendEmail.NOTID);              // Paramter Note Id
    		    pstmt2.setInteger(2, sendEmail.NTSID);
    		    rs2 = pstmt2.executeQuery();
    		    while (rs2.next()) {
    		        
                    TO =[];
                    OriginatorId = rs2.getNString(1);
                    TO.push(rs2.getNString(2));
                    
                    // Fetching Email Template 
            		EmailDetails = EmailCommon.getEmailTemplate( { conn: conn, SEQID: 2 } );
            
        		    // Creating link for portal
                    Link = common.GetPortalLink( OriginatorId, METID, conn );
                    
                    if( Object.keys(EmailDetails).length !== 0 ) {
                		
                		EmailSubject = EmailDetails.Subject;
                		EmailBody = EmailDetails.Body;
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#LINK', Link );
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGNO', METNM );
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGSUBJECT', MEETINGSUBJECT );
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#MEETINGAGENDA', MEETINGAGENDA );
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#MOM', MOM );
                		EmailBody = EmailCommon.replaceAll( EmailBody, '#NOTES', NOTEDISCRIPTION);

                        //function call to send mail    		
                		var result = CPIEmailNotification.sendEmail(conn, TO, CC, EmailSubject, EmailBody, ATTACHMENTS);
    
                        // Email Audit log
                        var eObj = {
                            "conn"   : conn,
                	        "TO"     : TO,                              // Send To', 
                	        "CC"     : CC,                              // CC', 
                	        "SEQID"  : 2,                               // Email Template Sequence ID',
                	        "SUBJT"  : EmailSubject,                    // Subject', 
                	        "EMLBD"  : EmailBody,                       // Email Body', 
                	        "APPNM"  : "Meeting",                       // Application name', 
                	        "SRVNM"  : "emailMeetingNoteSendTo",        // Service Name', 
                	        "STATS"  : result || '',                    // Status- ACTIVCE INACTIVE', 
                	        "ERRMSG" : "",                              // Error message', 
                	        "REFID"  : METID                            // Reference meeting id: FOREIGN KEY',
                    	};
                        EmailCommon.CreateEmailAuditLog( eObj );
        	        }
    		    }
    		}
		}
		
		returnobj = {
			"Success": "Email Success",
			"Payload"        : oInput
		};
		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? '); // Updated record as Email Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute(); // Execute Statement
    } catch (e) {
	    obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': emailMeetingNoteSendTo',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : METID || 0
		};
		common.dbErrorLog(obj);
        throw ErrorMsg; 
	}
}

//Email when CA Assigned
function emailCorrectiveActionAssigned(param){
    // variable declaration
	var query, pstmt, after, rs, oInput, returnobj, conn, sendEmail = [];
    var EmailSubject, EmailBody, TO = [], CC = [], ATTACHMENTS = [], obj, EmailDetails, Link, ASSIGNTO, CANUMBER, PRIORITY, DUEDATE, ACTIONREQUIRED, dueDtObj ;
    var Originator, OriginatorId, OriginatorMail, METNM, METID;
    
    try {
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs = pstmt.executeQuery();

		if (rs.next()) {
		    
		    // Decoding AES Encoded Payload
            oInput = JSON.parse(common.aesDecode(conn, rs.getNString(1)));
            sendEmail = oInput.SendEmail;


		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }

//************************************************************************************************************************   
            // Query to get meeting data
         
                  TO = []; 
            query = ' SELECT T.ATOID, T.ACTID, T1.VALUE AS SVRTY , T.DUEDT, M.METNM, T.ACTRQ, T.METID, E.EMPID, E.EMPNM, E.EMAIL        '+
                    ' FROM "ARBDR"."MTG_T_CACTN" T                                                                                      '+
                    ' LEFT JOIN "ARBDR"."MTG_M_MSTDT" T1 ON T.SVRTY = T1.SEQID AND T1.ISDEL = \'0\'                                     '+
                    ' INNER JOIN "ARBDR"."MTG_T_METDT" M ON LOWER( T.METID ) = LOWER( M.METID ) AND M.ISDEL= \'0\' AND M.ISAVE= \'0\'   '+
                    ' LEFT JOIN "ARBDR"."M_EMPDT" E ON LOWER( T.ATOID ) = LOWER( E.EMPID ) AND E.ISDEL= \'0\'                           '+
                    ' WHERE T.ACTID = ? AND T.ISDEL = \'0\'                                                                             ';
            pstmt = conn.prepareStatement(query);
    		pstmt.setInteger(1, sendEmail.ACTID );                      // Paramter Corrective Action Id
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
    		    OriginatorMail  = rs.getNString(10) || '';              // originator emai
    		    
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
    	        }
    		}
    

		}
		
    	returnobj = {
			"Success": "Email Success",
			"Payload"        : oInput
		};
		pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? '); // Updated record as Email Success
		pstmt.setNString(1, JSON.stringify(returnobj));
		pstmt.execute(); 
    } catch (e) {
	    obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': emailCorrectiveActionAssigned',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : METID || 0
		};
		common.dbErrorLog(obj);
        throw e; 
	}
}

//********************************************** Function to Delete Meetings ******************************************************

//function to Delete Meeting
function DeleteMeetings(param) {

	try {
		// variable declaration
		var conn, after, cstmt, pstmt, rs1, oInput = {},cstmt1,
			oDelMeetings ,
			returnObj = {};

		conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '"');
		rs1 = pstmt.executeQuery();
		if (rs1.next()) {

			// Decoding AES Encoded Payload
	        oInput = JSON.parse(common.aesDecode(conn,rs1.getNString(1)));
			oDelMeetings = oInput.oDelMeetings;
			
			
		    // Function call for audit log rate limit 
			if (common.validateRateLimit(param) === 1) { 
                throw rateLimitErrorMsg;
            }

//************************************************************************************************************************   
			// Procedure delete meetings
			cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prDeleteMeetings\"(?,?,?,?)");
			cstmt.setInteger(1, oDelMeetings.METID);                    // meeting Id
			cstmt.setNString(2, oDelMeetings.ISDEL);                    // delete flag
			cstmt.setNString(3, oDelMeetings.TMPDL);                    // Temp delete flag
			cstmt.setNString(4, oDelMeetings.REASON);                   // Temp delete flag
		    cstmt.execute();
			
			// Procedure to create delete meetings audit
			cstmt1 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateDeleteAuditLog\"(?,?,?)");
			cstmt1.setInteger(1, oDelMeetings.METID);                   // meeting Id
			cstmt1.setNString(2, oDelMeetings.BDESC);                   // Brief Description
			cstmt1.setNString(3, oDelMeetings.REASON);                  // Reason given by user
			cstmt1.execute();


			returnObj = {
				"Success": "Meeting deleted successfully."
			};
			pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
			pstmt.setNString(1, JSON.stringify(returnObj));
			pstmt.executeUpdate();
		}
	} catch (e) {
        
        var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': DeleteMeetings',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : oDelMeetings.METID || 0
		};
		common.dbErrorLog(obj);
         throw ErrorMsg;
	}
}

//*********************************************************Corrective ACtion***************************************//
//Send for followup
function SendToReviewMeetingCA(param){
    // variable declaration
	var conn, after, cstmt, cstmt1 ,pstmt,rs1,oInput = {},oReviewCA = {},returnObj = {};    
    
    try{ 
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '"');
		rs1 = pstmt.executeQuery();
		if(rs1.next()){
		     
		   // Decoding AES Encoded Payload
		   	oInput = JSON.parse(common.aesDecode(conn,rs1.getNString(1)));
		    oReviewCA = oInput.ReviewCA;            //  Send to Review CA
		    
		    
		    // Function call for audit log rate limit 
			if (common.validateAuditLog(param) === 1) { 
                throw rateLimitErrorMsg;
            }
	  
	        
/************************************************* Send to Review CA *******************************************************/
    	    // Procedure call
    	    cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateReviewMeetingCA\"(?,?,?,?)");                        // Procedures for Review Meeting CA
    		cstmt1 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateMeetingAttachment\"(?,?,?,?,?,?,?,?)");       // Procedures for Meeting Attachment
    	    
    	    cstmt.setInteger(1, oReviewCA.ACTID);               // Unique id
            cstmt.setInteger(2, oReviewCA.METID || 0);          // MEETING id	
            if(common.validateField(oReviewCA.RVAID)){
                cstmt.setNString(3, oReviewCA.RVAID);           // Review Assign Id 
            }else{ 
                cstmt.setNull(3);                               // Review Assign Id 
            }
            cstmt.setNString(4, oReviewCA.RVNOT || '');         // Review Note
    	    cstmt.execute();
    	    
    	    
    	    for( let j=0; j<oReviewCA.AttachDoc.length; j++){
        	    
        	    cstmt1.setInteger( 1, oReviewCA.AttachDoc[j].ATTID || 0 );      // Attachment Unique Id( Primary Key )',
        	    cstmt1.setInteger( 2, oReviewCA.ACTID ); 	                    // Corrective action Id
        	    cstmt1.setInteger( 3, oReviewCA.METID || 0 ); 	                // Meeting ID(Foreign Key)',
        	    if(common.validateField( oReviewCA.AttachDoc[j].CSUMID )){
        	        cstmt1.setInteger( 4, oReviewCA.AttachDoc[j].CSUMID );      // Create summary id(Foreign Key)',
        	    }else{
                    cstmt1.setNull(4);
                }            	    
        	    if(common.validateField( oReviewCA.AttachDoc[j].DSUMID )){
        	        cstmt1.setInteger( 5, oReviewCA.AttachDoc[j].DSUMID );      // Delete summary id(Foreign Key)',
        	    }else{
                    cstmt1.setNull(5);
                }
        	    cstmt1.setNString( 6, oReviewCA.AttachDoc[j].ATTNM || '');      // Attachment Name',
        	    cstmt1.setNString( 7, oReviewCA.AttachDoc[j].OBJID || '');      // Object ID/CMSID',
        	    cstmt1.setNString( 8, 'CAAttachment' ); 	                    // Tab name',
                cstmt1.execute();
        	}
        	

/***************************************************************************************************************************/
            // Audit log
    	    common.createAuditLog(
    	        constant.MeetingConstant.ApplicationName, 
    	        oReviewCA.METID, 
    	        constant.MeetingConstant.ServicePath,
    		    constant.MeetingConstant.TabMeeting, 
    		    oInput, 
    		    param
    		);

    	    returnObj = {
    	        "Success" : "CA Reviewed"
    	    };
    	    pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
    	    pstmt.setNString(1,JSON.stringify(returnObj));
    	    pstmt.executeUpdate();
		}
    } catch (e) {
	    var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': SendToReviewMeetingCA',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : oReviewCA.METID || 0
		};
		common.dbErrorLog(obj);
        throw ErrorMsg;     
    }
} 

//function for close / follow up meeting Corrective action
function closeFollowUpMeetingCA(param){
    // variable declaration
	var conn, after, cstmt, cstmt1 ,pstmt,rs1,oInput = {}, oCloseFollowUpCA = {},returnObj = {};
    
    try{ 
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '"');
		rs1 = pstmt.executeQuery();
		if(rs1.next()){
		      
		   // Decoding AES Encoded Payload
		   oInput = JSON.parse(common.aesDecode(conn,rs1.getNString(1)));
		   oCloseFollowUpCA = oInput.CloseFollowUpCA;            //  Send to Close/ Follow up CA
		    
		    
		   // Function call for audit log rate limit 
	        if (common.validateAuditLog(param) === 1) { 
                throw rateLimitErrorMsg;
            }
       
    
    
/*********************************************** Send to close FollowUp Meeting CA ************************************************/
    	    // Procedure call    
            cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateCloseFollowUpMeetingCA\"(?,?,?,?)");             // preparing callable statement
	        cstmt1 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateUpdateMeetingAttachment\"(?,?,?,?,?,?,?,?)");   // preparing callable statement
	        
	        cstmt.setInteger(1, oCloseFollowUpCA.ACTID);               // Unique id
            cstmt.setInteger(2, oCloseFollowUpCA.METID || 0);          // MEETING id	
            cstmt.setNString(3, oCloseFollowUpCA.CFNOT);               // Closure / Follow Up Note 
            cstmt.setInteger(4, oCloseFollowUpCA.RCFLG);               // Flag (Reject = 1 / Close = 2 / Otherwise = -1 )
		    cstmt.execute();
		    
		    for( let j=0; j<oCloseFollowUpCA.AttachDoc.length; j++){
        	    
        	    cstmt1.setInteger( 1, oCloseFollowUpCA.AttachDoc[j].ATTID || 0 );       // Attachment Unique Id( Primary Key )',
        	    cstmt1.setInteger( 2, oCloseFollowUpCA.ACTID ); 	                    // Corrective action Id
        	    cstmt1.setInteger( 3, oCloseFollowUpCA.METID || 0 ); 	                // Meeting ID(Foreign Key)',
        	    if(common.validateField( oCloseFollowUpCA.AttachDoc[j].CSUMID )){
        	        cstmt1.setInteger( 4, oCloseFollowUpCA.AttachDoc[j].CSUMID );       // Create summary id(Foreign Key)',
        	    }else{
                    cstmt1.setNull(4);
                }            	    
        	    if(common.validateField( oCloseFollowUpCA.AttachDoc[j].DSUMID )){
        	        cstmt1.setInteger( 5, oCloseFollowUpCA.AttachDoc[j].DSUMID );       // Delete summary id(Foreign Key)',
        	    }else{
                    cstmt1.setNull(5);
                }
        	    cstmt1.setNString( 6, oCloseFollowUpCA.AttachDoc[j].ATTNM || '');       // Attachment Name',
        	    cstmt1.setNString( 7, oCloseFollowUpCA.AttachDoc[j].OBJID || '');       // Object ID/CMSID',
        	    cstmt1.setNString( 8, 'CFAttachment' ); 	                            // Tab name',
                cstmt1.execute();
        	}
        
//************************************************************************************************************************	
	    // Audit log
		    common.createAuditLog(
		        constant.MeetingConstant.ApplicationName, 
		        oCloseFollowUpCA.METID, 
		        constant.MeetingConstant.ServicePath,
			    constant.MeetingConstant.TabMeeting, 
			    oInput, 
			    param
			);


	        returnObj = {
		        "Success" : "CA Close / Follow up"
		    };
		    pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
		    pstmt.setNString(1,JSON.stringify(returnObj));
		    pstmt.executeUpdate();
		}
    }catch(e){
        var obj = {
            "ApplicationName": "Review Stop Card",
            "ServiceName": constant.MeetingConstant.ServicePath + ': closeFollowUpMeetingCA',
            "Payload":oInput,
            "ErrorText":e.toString()
        };
        common.dbErrorLog(obj);
        throw ErrorMsg;     
        
    }
}


//Update Meeting Corrective Action
function updateMeetingCA(param){
    // variable declaration
	var conn, after, cstmt, OACTID = 0,pstmt,rs1,oInput = {}, oUpdateMeetingCA = {},returnObj = {};
	         
    try{ 
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '"');
		rs1 = pstmt.executeQuery();
		if(rs1.next()){
		      
		     
		    // Decoding AES Encoded Payload
		   	oInput = JSON.parse(common.aesDecode(conn,rs1.getNString(1)));
		    oUpdateMeetingCA = oInput.UpdateMeetingCA;            //  Send to Close/ Follow up CA
		        
		    
		    // Function call for audit log rate limit 
	        if (common.validateAuditLog(param) === 1) { 
                  throw rateLimitErrorMsg;
             }
       
	        if(Object.keys( oUpdateMeetingCA ).length !== 0){
	    
    		    cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prUpdateMeetingCA\"(?,?,?,?,?,?,?,?)"); 
    		    
		        cstmt.setInteger(1,  oUpdateMeetingCA.ACTID);               // Meeting CA Unique Id
    		    cstmt.setInteger(2,  oUpdateMeetingCA.METID);               // Meeting ID
    		    cstmt.setInteger(3,  oUpdateMeetingCA.SVRTY);               // severity
    		    cstmt.setDate(4,     oUpdateMeetingCA.DUEDT);               // due daet
    		    cstmt.setNString(5,  oUpdateMeetingCA.ATOID);               // Assigned To(ID)
    		    cstmt.setNString(6, oUpdateMeetingCA.ACTRQ);                // Action Required
    		    cstmt.setInteger(7, oUpdateMeetingCA.STATS);                // status
    		    cstmt.execute();
    		    OACTID = cstmt.getInteger(8);                               // Output CA Id
		    }
        
        
        // Audit log
		    common.createAuditLog(
		        constant.MeetingConstant.ApplicationName, 
		        oUpdateMeetingCA.METID, 
		        constant.MeetingConstant.ServicePath,
			    constant.MeetingConstant.TabMeeting, 
			    oInput, 
			    param
			);
    
	        returnObj = {
		        "Success" : "CA updated Successfully"
		    };
		    if (OACTID !== 0) {
                returnObj.OACTID = OACTID;
            } 
		    pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');     //Update payload with success
		    pstmt.setNString(1,JSON.stringify(returnObj));
		    pstmt.executeUpdate();
		}
    }catch(e){
        var obj = {
            "ApplicationName"   : "Review Stop Card",
            "ServiceName"       :"updateMeetingCA",
            "Payload"           :oInput,
            "ErrorText"         :e.toString()
        };
        common.dbErrorLog(obj);
        throw ErrorMsg; 
    }
}

// CREATE BULK CORRECTIVE ACTIONS
function CreateBulkCorrectiveActions(param){
    
    try{ 
        // variable declaration
		var conn, after, cstmt2,pstmt,rs1,oInput = {},oMeetingCA = [],returnObj = {},pstmt2,rs2,DUEDT;
        
        conn = param.connection;
		after = param.afterTableName;
		pstmt = conn.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '"');
		rs1 = pstmt.executeQuery();
		if(rs1.next()){
		      
    		// Decoding AES Encoded Payload
           
    		oInput = JSON.parse(common.aesDecode(conn,rs1.getNString(1)));
            oMeetingCA = oInput.oMeetingCA;                 //  Corrective Action
            var ACTRQ  = oMeetingCA.ACTRQ.toString()

	      
	        /*************************************************Corrective Actions Details*******************************************/
            cstmt2 = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::PrCreateUpdateBulkCorrectiveAction\"(?,?,?,?,?,?,?,?,?,?,?,?,?)");    // preparing callable statement
            const date = new Date();
            
            if(common.validateField(oMeetingCA.SVRTY)) {
                var query2 =
                    ' SELECT TXDES FROM "ARBDR"."MTG_M_MSTDT" '+
                    ' WHERE ISDEL = \'0\' AND SEQID = ?  ';  
                pstmt2 = conn.prepareStatement(query2);
                pstmt2.setInteger(1, oMeetingCA.SVRTY);                     // Claim  Id
                rs2 = pstmt2.executeQuery(); 
                while (rs2.next()) {
                    var DAYS = rs2.getNString(1) ; 
                }
                var aDAYS = [];
                var DUEDT = '';
                aDAYS = DAYS.split(",");
            }
            cstmt2.setInteger(1,  oMeetingCA.ACTID);                                // Meeting CA Unique Id
            cstmt2.setInteger(2,  oMeetingCA.METID);                                // Meeting ID
            if (common.validateField(oMeetingCA.SVRTY)) {
                cstmt2.setInteger(3,  oMeetingCA.SVRTY);                    // severity
            }
            else{
                cstmt2.setNull(3);
            }
            cstmt2.setNString(4,  oMeetingCA.LGRP);                                 // Group
            cstmt2.setNString(5,  oMeetingCA.LOCTN);                                // Location
            cstmt2.setNString(6,  oMeetingCA.ACRBY);                                // CA Created by
            cstmt2.setDate(7,  oMeetingCA.ACRDT);                                   // CA Created date
            if(common.validateField(oMeetingCA.SVRTY)) {
                if (aDAYS[1] === 'M') {
                    date.setMonth(date.getMonth() + parseInt(aDAYS[0]));    
                    var year = date.getFullYear();
                    var month =  pad(date.getMonth() + 1);                  // Months are 0-indexed
                    var day = pad(date.getDate());
                    var DUEDT = `${year}-${month}-${day}`;
                    cstmt2.setDate(8, DUEDT.toString());      
                }
                if (aDAYS[1] === 'D') {
                    date.setDate(date.getDate() + parseInt(aDAYS[0])); 
                    var year = date.getFullYear();
                    var month =  pad(date.getMonth() + 1);                  // Months are 0-indexed
                    var day = pad(date.getDate());
                    var DUEDT = `${year}-${month}-${day}`;
                    cstmt2.setDate(8, DUEDT.toString()); 
                }
            }
            else{
                cstmt2.setNull(8);
            }  
            cstmt2.setNString(9,  oMeetingCA.ATOID);                                // Assigned To(ID)
            cstmt2.setNString(10, oMeetingCA.ACTRQ);                                // Action Required
            cstmt2.setInteger(11, oMeetingCA.STATS);                                // status
            if(common.validateField( oMeetingCA.BLFLG ) ) {
     	        cstmt2.setNString(12, oMeetingCA.BLFLG );                           // 1-for duplicate/ 2- for bulk load trigger flag                             
     	    }else{
                cstmt2.setNull(12);                
            }
            cstmt2.execute();
            var OACTID = cstmt2.getInteger(13);                                     // Output CA Id


            // Schedulling job for CA created/ update email
            if ( oMeetingCA.STATS != 28 && oMeetingCA.STATS != 29  && !( oMeetingCA.ACTID === 0 && oMeetingCA.BLFLG === '1' ) )  {
	            var result = common.scheduleJob( conn, OACTID )
		    }
		    

            // summary creation
            var SummaryID = 0;
            var summaryObj = {
	            METID: oMeetingCA.METID,                                            // Operation Id To create Summary
	            DOCID: null,                                                        // Document Id
	            conn: conn,                                                         // Connection 
	            TABNM: constant.MeetingConstant.TabCorrectiveActions,               // Tab name 
	            DESCR: constant.MeetingConstant.CreateCorrectiveAction,             // Description 
	            TABAR: constant.MeetingConstant.TabCorrectiveActionsArabic,         // Tab name -Arabic
		        DESAR: constant.MeetingConstant.CreateCorrectiveActionArabic,       // Description -Arabic
	            SUBDT: oMeetingCA.SUBDT,                                            // Submitted Date 
	            SUBTM: oMeetingCA.SUBTM,                                            // Submitted Time
	            NOTES: ''                                                           // Notes
            };
    		SummaryID = common.createSummary(summaryObj);
    		
    		
    		// Audit log
            common.createAuditLog(
		        ((oMeetingCA.BLFLG === '2') ? constant.MeetingConstant.TabCorrectiveActionsBulk : constant.MeetingConstant.TabCorrectiveActionsDuplicate ),
		        oMeetingCA.METID, 
		        constant.MeetingConstant.ServicePath,
			    constant.MeetingConstant.TabMeeting, 
			    oInput, 
			    param
			);

		}
		
        // RETURN OBJECT
	    returnObj = {
		    "ACTID" : OACTID
		};
	    pstmt = conn.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
	    pstmt.setNString(1,JSON.stringify(returnObj));
	    pstmt.executeUpdate();

    }catch(e){
        var obj = {
			"ApplicationName": constant.MeetingConstant.ApplicationName,
			"ServiceName"    : constant.MeetingConstant.ServicePath + ': CreateBulkCorrectiveActions',
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : oMeetingCA.METID || 0
		};
		common.dbErrorLog(obj);
         throw ErrorMsg;
    }
} 








