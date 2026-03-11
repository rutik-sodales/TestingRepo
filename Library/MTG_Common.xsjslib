/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar / Rutik Mandlik  					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Common Functionality			        	            */
/* Library/Service Name     :  MTG_Common.xsjslib                                   */
/************************************************************************************/

//AES Encoding/Decoding library
$.import("ARBDR.MTG.Library", "AESEncodeDecode");
var Crypto = $.ARBDR.MTG.Library.AESEncodeDecode.CryptoJS;

//Env specific data
$.import("ARBDR.MTG.envConfiguration", "envConfig");
var envData = $.ARBDR.MTG.envConfiguration.envConfig;


// error Message for rate limit
var rateLimitErrorMsg = '*An unexpected error has occurred. Your user has been deactivated . Please contact Admin.*';
// error Message for mandatory error message
var mandatoryErrorMsg = '*Please fill all mandatory fields.*';
// error Message on service fail
var ErrorMsg = 'Internal error occured. Please contact admin';


/********************************************** Validation *****************************************************/
// This function is used to validate field
function checkMandatoryField(value) {
	// Check if the value is neither undefined, null, nor an empty string
	if (value !== undefined && value !== null && value !== '') {
		return value; // Value is valid
	} else {
		throw mandatoryErrorMsg;
	}
}

// This function is used to validate field
function validateField(value) {
	// Check if the value is neither undefined, null, nor an empty string
	if (value !== undefined && value !== null && value !== '') {
		return true; // Value is valid
	} else {
		return false; // Value is invalid
	}
}

// This function is used to validate array
function validateArray(value) {
	// Check if the value is neither undefined nor null and has elements (length > 0)
	if (Array.isArray(value) && value.length > 0) {
		return true; // Valid non-empty array
	} else {
		return false; // Invalid or empty array
	}
}

// This function is used to add Leading Zero
function lPad(str, len) {

	var s = str.toString();
	while (s.length < len) {
		s = "0" + s;
	}
	return s;
}


/********************************************** DB Error log **************************************************/
// Error Log to maintain Database side errors
function dbErrorLog(obj) {

	var conn = $.db.getConnection();

	var cstmt = conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateErrorHandling\"(?,?,?,?,?,?)"); //preparing callable statement
	cstmt.setNString(1, obj.ApplicationName || '');             // Application Name
	cstmt.setNString(2, obj.ServiceName || '');                 // Service Name         
	cstmt.setNString(3, JSON.stringify(obj.Payload) || '');     // Payload 
	cstmt.setNString(4, obj.ErrorText || '');                   // Error text
	cstmt.setNString(5, 'DB');                                  // Service Name
	cstmt.setInteger(6, obj.METID || 0);                        // Meeting Id
	cstmt.execute();

	conn.commit();                                              // Connection Commit 
	conn.close();                                               // Connection Close 
}

/********************************************** Audit/summary **************************************************/
// Function for Audit log
function createAuditLog(ENTTY, FKYID, SVNAM, VIEW, PAYLD, param) {

	var cstmt;

	// Procedure for inserting records
	cstmt = param.connection.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateAuditLog\"(?,?,?,?,?)");
	cstmt.setNString(1, ENTTY || '');                          // Entity
	cstmt.setBigInt(2, FKYID);                                 // Foreign key id
	cstmt.setNString(3, SVNAM || '');                          // Service Name
	cstmt.setNString(4, VIEW || '');                           // View
	cstmt.setClob(5, JSON.stringify(PAYLD) || '');             // Payload
	cstmt.execute();
}

// Function to create Summary
function createSummary(object) {
	try {
		//variable declaration 
		var cstmtForSummary;

		//Procedure call to create Summary
		cstmtForSummary = object.conn.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateSummary\"(?,?,?,?,?,?,?,?,?,?)"); //preparing callable statement

		if (validateField(object.METID)) {
			cstmtForSummary.setBigInt(1, object.METID);         // Unique id OF MTG_T_METDT Table 
		} else {
			cstmtForSummary.setNull(1);
		}

		if (validateField(object.DOCID)) {
			cstmtForSummary.setBigInt(2, object.DOCID);         // Attachment ID
		} else {
			cstmtForSummary.setNull(2);
		}

		cstmtForSummary.setNString(3, object.TABNM || '');      // Tab Updated Name
		cstmtForSummary.setNString(4, object.DESCR || '');      // Updated Details/ Description

		if (validateField(object.SUBDT)) {
			cstmtForSummary.setDate(5, object.SUBDT);           // Updated Details/ Description
		} else {
			cstmtForSummary.setNull(5);
		}
		if (validateField(object.SUBTM)) {
			cstmtForSummary.setTime(6, object.SUBTM);           // Updated Details/ Description
		} else {
			cstmtForSummary.setNull(6);
		}
		
		cstmtForSummary.setNString(7, object.DESAR || '');      // Updated Details/ Description - Arabic
		cstmtForSummary.setNString(8, object.TABAR || '');      // Tab Updated Name - Arabic

		if (validateField(object.NOTES)) {
			cstmtForSummary.setNString(9, object.NOTES);        // Notes
		} else {
			cstmtForSummary.setNull(9);
		}
		
		cstmtForSummary.execute();
		return cstmtForSummary.getInteger(10);                  // Return Summary ID

	} catch (e) {
		throw ErrorMsg;
	}
}

 
/********************************************** Rate Limit *****************************************************/
function validateRateLimit(param) {
 
    try {
        // variable declaration 
        var query, rs, pstmt;
        
        // Query to get Audit log details from DB
        query = ' SELECT COUNT(EVENT_ACTION),SESSION_USER FROM Audit_log WHERE LOWER(USER_NAME) = LOWER(SESSION_USER) '+
                ' AND EVENT_ACTION IN(\'INSERT\',\'UPDATE\',\'DELETE\') AND TIMESTAMP BETWEEN ADD_SECONDS(CURRENT_TIMESTAMP,-3*60) AND (CURRENT_TIMESTAMP) '+
                ' AND AUDIT_POLICY_NAME = \'ARBDR_AUDIT\' ';
  
        pstmt = param.connection.prepareStatement(query);
        rs = pstmt.executeQuery();
        while (rs.next()) {
            var count = rs.getInteger(1);
            // if insert or update operation is greater than 1000
            if (count >= 2000) {

                var dest = $.net.http.readDestination("ARBDR.MTG.Library", "RateLimit_database");              // Call destination.
                var client = new $.net.http.Client();
                var req = new $.web.WebRequest($.net.http.POST, "/ARBDR/MTG/Library/RateLimit_DeactivateUser.xsjs");    // Call web request.

                var Payload = {
                    "SessionUser": rs.getNString(2)
                };
                req.setBody(JSON.stringify(Payload));               // Setting Payload As Request Body
                client.request(req, dest);
                var response = client.getResponse();                // Response
                // var oData = JSON.parse(response.body.asString());   // Response as string 

                return 1;
            }
        }
        return 0;

    } catch (e) {
        var obj = {
			"ApplicationName"   : "Meeting",
			"ServiceName"       : "/ARBDR/MTG/Library/MTG_Common.xsjslib: validateRateLimit",
			"Payload"           : '',
			"ErrorText"         : e.toString()
		};
		dbErrorLog(obj);
        throw ErrorMsg;
    }
}


/********************************************** AES Deocde *****************************************************/
//AES Decode function
function aesDecode(conn,payload) {
        
    var KeyQuery = ' SELECT LABTX FROM "ARBDR"."INC_M_LABEL" WHERE LABTY = \'L_ZKEY\' AND ISDEL = \'0\' '; 
    var pstmtKey = conn.prepareStatement(KeyQuery);
    var rsKey    = pstmtKey.executeQuery();
    var keyFetch = '';
    while(rsKey.next()){
        
        keyFetch = rsKey.getNString(1) || '';
    }
    if(keyFetch === ''){
        throw 'Key\'s are mismatched, If issue persist please contact admin.';
    }
    else{
        var key  = keyFetch.substring(2, keyFetch.length-4);
        var V_Payload = Crypto.AES.decrypt(payload, key).toString(Crypto.enc.Utf8);
        return V_Payload;
    }
    conn.close();
}

//AES Encode function
function aesEncode(payload) {

    var conn = $.db.getConnection(); 
    var KeyQuery = ' SELECT LABTX FROM "ARBDR"."INC_M_LABEL" WHERE LABTY = \'L_ZKEY\' AND ISDEL = \'0\' '; 
    var pstmtKey = conn.prepareStatement(KeyQuery);
    var rsKey    = pstmtKey.executeQuery();
    var keyFetch = '';
    while(rsKey.next()){

        keyFetch = rsKey.getNString(1) || '';
    }
    if(keyFetch === ''){
        throw 'Key\'s are mismatched, If issue persist please contact admin.';
    }
    else{
        var key  = keyFetch.substring(2, keyFetch.length-4);
        var V_Payload = Crypto.AES.encrypt(payload, key).toString();
        return V_Payload;
    }
}


/********************************************** Error log for UI ***********************************************/
function UIErrorLog(param) {
	var oInput= {}, cstmt, conn1, after, pstmt1, pstmt2, rs1, returnobj, oErrorHandling = {};

	try {
		// Get the table name for the 'after' table from the param object
		after = param.afterTableName;
		conn1 = param.connection;
		pstmt1 = conn1.prepareStatement('SELECT D4OXYPALUYAIDNSO FROM "' + after + '" ');
		rs1 = pstmt1.executeQuery();
		if (rs1.next()) {                                       // If data is found in the result set
			
	       // oInput = JSON.parse(rs1.getNString(1));             // Parse the JSON data stored in the database field D4OXYPALUYAIDNSO
			oInput = JSON.parse(aesDecode( conn1, rs1.getNString(1)));
	        
	        // Extract relevant case
			oErrorHandling  = oInput.ErrorHandling;

        	cstmt = conn1.prepareCall("CALL \"ARBDR.MTG.Procedures::prCreateErrorHandling\"(?,?,?,?,?,?)"); //preparing callable statement
        	cstmt.setNString(1, oErrorHandling.ApplicationName || '');              // Application Name
        	cstmt.setNString(2, oErrorHandling.ServiceName || '');                  // Service Name          
        	cstmt.setNString(3, JSON.stringify( oErrorHandling.Payload ) || '');    // Payload
        	cstmt.setNString(4, JSON.stringify( oErrorHandling.ErrorText ) || '');  // Error Text
        	cstmt.setNString(5, 'UI');                                              // Service Name
        	cstmt.setInteger(6, oErrorHandling.METID);                              //Meeting Id (Foreign Key)
	        cstmt.execute();
	        

		  	returnobj = {
                "Success":'Status Update Successfully'
            }; 
		    pstmt2 = param.connection.prepareStatement('UPDATE "' + after + '" SET D4OXYPALUYAIDNSO = ? ');
    		pstmt2.setNString(1, JSON.stringify(returnobj));
    		pstmt2.execute(); // Execute Statement
		} 
	} catch (e) {
	    var obj = {
			"ApplicationName": "Meeting",
			"ServiceName"    : "/ARBDR/MTG/Library/MTG_Common.xsjslib: UIErrorLog",
			"Payload"        : oInput,
			"ErrorText"      : e.toString(),
			"METID"          : oErrorHandling.METID || 0
		};
		dbErrorLog(obj);
        throw ErrorMsg;  
	}
}


/********************************************** LINK UI ********************************************************/
function GetPortalLink( EmpID, Systemid, conn ){
    // variable
    var query1, pstmt1, rs1, USRRL, RGUID, GenratedUrl;
    // Fecthing Employee role
    query1 = 'SELECT T1.USRRL, T1.ROLEID '+	
            'FROM "ARBDR"."M_EMPDT" EMP '+
            'LEFT JOIN (  '+ 
                'select USRID, \'Director\'     AS USRRL, 3 AS ROLEID from "ARBDR"."M_RLDIR" WHERE ISDEL = \'0\' AND STATU = \'0\'  UNION    '+
                'select USRID, \'Employee\'     AS USRRL, 1 AS ROLEID from "ARBDR"."M_RLEMP" WHERE ISDEL = \'0\' AND STATU = \'0\'  UNION    '+
                'select USRID, \'Leadership\'   AS USRRL, 4 AS ROLEID from "ARBDR"."M_RLEXT" WHERE ISDEL = \'0\' AND STATU = \'0\'  UNION    '+
                'select USRID, \'Manager\'      AS USRRL, 2 AS ROLEID from "ARBDR"."M_RLMGR" WHERE ISDEL = \'0\' AND STATU = \'0\'  UNION    '+
                'select USRID, \'Externaluser\' AS USRRL, 5 AS ROLEID from "ARBDR"."M_RLTRD" WHERE ISDEL = \'0\' AND STATU = \'0\'   '+
            ') T1 ON LOWER(T1.USRID) = LOWER(EMP.EMPID)  '+
            'WHERE EMP.ISDEL=\'0\' AND LOWER(EMP.EMPID) = LOWER(?)';
    pstmt1  = conn.prepareStatement(query1);
    pstmt1.setNString(1, EmpID || '');
    rs1 = pstmt1.executeQuery();
    if(rs1.next()){
        USRRL = rs1.getNString(1) || '';
       
    }
    
    // Fetching Schematic object
    query1 = ' SELECT ROLNM, APPNM, RGUID '+
             ' FROM "ARBDR"."MTG_M_ROLPH" WHERE ISDEL = \'0\' AND ROLNM = ?  ';
    pstmt1  = conn.prepareStatement(query1);
    pstmt1.setNString(1, USRRL );
    rs1 = pstmt1.executeQuery();
    if(rs1.next()){
        RGUID = rs1.getNString(3) || ''; 
    }
    
    GenratedUrl = envData.portal_URL + '/sites?siteId=3068971a-acf6-4673-962c-9179ee47bf90#' + RGUID +'-Display&/uauxw2u202iqu0lb/' + Systemid.toString();
    return GenratedUrl;
}


/********************************************** Schedular ********************************************************/

//function to return the cron expression for on given datetime.
function cronGenerator(nextDateTime) {
	var dayObj = {
		0: "sun",
		1: "mon",
		2: "tue",
		3: "wed",
		4: "thu",
		5: "fri",
		6: "sat"
	};

	var year = nextDateTime.getFullYear();
	var month = nextDateTime.getMonth();
	month += 1;
	var date = nextDateTime.getDate();
	var day = nextDateTime.getDay();
	var hour = nextDateTime.getHours();
	var minute = nextDateTime.getMinutes();
	var second = nextDateTime.getSeconds();
	var dateArr = [year.toString(), month.toString(), date.toString(), dayObj[day].toString(), hour.toString(), minute.toString(), second.toString()];
	var cron = dateArr.join(" ");
	return cron;
}

//Works only for DB connection
function scheduleJob( conn , actId ) {
	try {
		var schedule, myjob, currentDateTime, cron, nextDateTime, addMinutes, cstmt;
		var jobName = 'ARBDR.MTG.Scheduler.MTG_CorrevtiveActionCreatedTrigger';            // JOB PATH as job Name

		myjob = new $.jobs.Job({
			uri: "/ARBDR/MTG/Scheduler/MTG_CorrevtiveActionCreatedTrigger.xsjob"           // path to XSJOB
		});

        var pending = 0;
        var query = ' SELECT  COUNT(*) '+
                    ' FROM "_SYS_XS"."JOB_LOG" '+
                    ' WHERE NAME = \'ARBDR.MTG.Scheduler::MTG_CorrevtiveActionCreatedTrigger\' '+
                    ' AND PLANNED_TIME > CURRENT_TIMESTAMP AND STATUS = \'SCHEDULED\'  ';                                                                           
        var pstmt = conn.prepareStatement(query);
		var rs = pstmt.executeQuery();
	    if(rs.next()){
		    pending = rs.getInteger(1);               // assigned to ID
	    }
        pending = pending * 10 * 1000;

		currentDateTime = new Date();
		addMinutes = 1;
		nextDateTime = new Date();
		nextDateTime.setTime(currentDateTime.getTime() + (addMinutes * 60 * 1000) + pending );

		cron = cronGenerator(nextDateTime);

		// add schedule
		schedule = myjob.schedules.add({
			"description": "dynamically scheduling for Correvtive Action Created email Trigger",
			"xscron": cron.toString(),
			"parameter": {
				"actId": actId
			}
		});

// 		myjob.configure({
// 			user: envData.User_Id,
// 			password: envData.User_Pass,
// 			locale: "EN",
// 			status: true,
// 			start_time: null,
// 			end_time: null,
// 			session_timeout: 50000
// 		});

        schedule = 1;

	} catch (e) {
		//If Error set schedule to 0
		schedule = 0;
	}
	return schedule;
}










