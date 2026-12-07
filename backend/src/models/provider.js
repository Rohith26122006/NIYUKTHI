'use strict';

let modelsPromise;

async function getModels() {
  if (!modelsPromise) {
    const models = require('./index');
    modelsPromise = Promise.all(Object.values(models).map((model) => model.init()))
      .then(() => models)
      .catch((error) => {
        modelsPromise = undefined;
        throw error;
      });
  }
  return modelsPromise;
}

module.exports = { getModels };
