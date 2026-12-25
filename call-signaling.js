// Video call signaling. Goes in the same folder as server.js.
module.exports = function (io) {

    io.on("connection", (socket) => {

        // Who is this? Comes from the login session.
        const user = socket.request.session && socket.request.session.user;
        if (!user) return;

        const myRoom = "user-" + user.id;
        socket.join(myRoom); // lets us reach this person on any page

        // Room ids look like "3-7". Returns the other person's id,
        // or null if the logged-in user is not part of the room.
        function otherUser(roomId) {
            const ids = String(roomId).split("-");
            if (ids.length !== 2 || !ids.includes(String(user.id))) return null;
            return ids.find(id => id !== String(user.id)) || null;
        }

        // Ignore events for calls this user does not belong to
        socket.use(([event, data], next) => {
            const roomId = data && data.roomId ? data.roomId : data;
            if (otherUser(roomId)) next();
        });

        // Stop the popup on the person we were ringing
        function stopRinging() {
            if (!socket.ringing) return;
            io.to("user-" + otherUser(socket.ringing)).emit("ring-stop", socket.ringing);
            socket.ringing = null;
        }

        socket.on("join-call", (roomId) => {
            socket.join(roomId);
            socket.to(roomId).emit("user-joined", socket.id);
        });

        socket.on("call-user", (roomId) => {
            socket.ringing = roomId;
            socket.to(roomId).emit("incoming-call"); // already on the call page
            io.to("user-" + otherUser(roomId)).emit("ring", {
                roomId: roomId,
                callerName: user.fullname
            });
        });

        socket.on("accept-call", (roomId) => {
            socket.to(roomId).emit("call-accepted");
            io.to(myRoom).emit("ring-stop", roomId); // close my other popups
        });

        socket.on("decline-call", (roomId) => {
            socket.to(roomId).emit("call-declined");
            io.to(myRoom).emit("ring-stop", roomId);
        });

        socket.on("offer", ({ roomId, offer }) => {
            socket.to(roomId).emit("offer", offer);
        });

        socket.on("answer", ({ roomId, answer }) => {
            socket.to(roomId).emit("answer", answer);
        });

        socket.on("ice-candidate", ({ roomId, candidate }) => {
            socket.to(roomId).emit("ice-candidate", candidate);
        });

        socket.on("end-call", (roomId) => {
            stopRinging();
            socket.to(roomId).emit("call-ended");
        });

        // Caller closed the page before anyone answered
        socket.on("disconnect", stopRinging);

    });

};
