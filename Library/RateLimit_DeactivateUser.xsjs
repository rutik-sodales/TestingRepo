/******************************** Project : ADC Meeting *****************************/
/* Developer Name           :  Nikita Kumbhar                					    */
/* Date                     :  08/12/2025											*/
/* Application Name         :  Meeting		        	                            */
/* Functionality            :  Rate Limit			        	                    */
/* Library/Service Name     :  RateLimit_DeactivateUser.xsjs                        */
/************************************************************************************/

function handelPost() {
    var bodyStr = $.request.body ? $.request.body.asString() : undefined;
    
    // If the payload is empty, set HTTP Response status to Error
    if (bodyStr === undefined) {
        $.response.status = $.net.http.INTERNAL_SERVER_ERROR;
        return {
            "myResult": "Missing BODY"
        };
    }
    
    try {
        //Variable Declaration 
        var query, pstmt, conn, sessionUser, oInput = {};

        conn = $.db.getConnection();        // DB connection 
        oInput = JSON.parse(bodyStr);
        sessionUser = oInput.SessionUser;   // Payload In Session User

        //Deactivation Of Session User   
        query = ' alter user ' + sessionUser + ' deactivate user now ';
        pstmt = conn.prepareStatement(query);
        pstmt.execute();
        return 1;

    } catch (e) {
        // In case of exception, set Response status as Internal server error
        $.response.status = $.net.http.INTERNAL_SERVER_ERROR;
        //Set return object as the exception/error message 
        return {
            "error": e.message.toString() 
        };
    }
}

function validateInput() {
    return true;
}

function processRequest() {
    if (validateInput()) {
        try {
            switch ($.request.method) {
                case $.net.http.POST: // POST method is used. 
                    $.response.setBody(JSON.stringify(handelPost()));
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
