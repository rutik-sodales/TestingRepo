/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Rutik Mandlik  					                    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Job Scheduling			        	                */
/* Library/Service Name     :  MTG_JobScheduler.xsjs                                */
/************************************************************************************/
// Import library
$.import("ARBDR.MTG.Library", "MTG_Common");
var common = $.ARBDR.MTG.Library.MTG_Common;

var ErrorMsg = common.ErrorMsg;                     // Common Error message

//mark task as overdue if due date is pass
function CorrectiveActionOverdue() {
	try {
		var cstmt;
		var conn = $.db.getConnection();

		cstmt = conn.prepareCall(
			"CALL\"ARBDR.MTG.Procedures::prUpdateCorrectiveActionOverdue\"()");
        cstmt.execute();
        
		conn.commit();
		conn.close();
		
	} catch (e) {
	    var obj = {
			"ApplicationName": "Meeting",
			"ServiceName"    : '/ARBDR/MTG/Library/MTG_JobScheduler.xsjs/CorrectiveActionOverdue',
			"Payload"        : '',
			"ErrorText"      : e.toString(),
			"METID"          : 0
		};
		common.dbErrorLog(obj);
		throw ErrorMsg;
	}

}










