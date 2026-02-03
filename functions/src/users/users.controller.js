const testAuth = (req, res) => {
  res.send({
    uid: req.user.uid,
    role: req.user.role,
  });
};

module.exports = {testAuth};
