const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        console.log('Token not found')
        return res.status(401).json({
            status: 'error',
            message: 'Token not found',
            data: null,
            errors: []
        });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({
                status: 'error',
                message: 'Unauthorized token',
                data: null,
                errors: []
            });
        }
        req.user = user;
        next();
    });
};

module.exports = { verifyToken };
