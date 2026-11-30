import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("RAMEvolution", (m) => {
  const productionRates = m.getParameter<bigint[]>("productionRates");
  const rateWeiPerToken = m.getParameter<bigint>("rateWeiPerToken");
  const initialLiquidityWei = m.getParameter<bigint>("initialLiquidityWei");

  const token = m.contract("RAMToken");
  const factory = m.contract("CFactory", [token, productionRates]);
  // Delegated accounts may only have one transaction pending at a time.
  const exchange = m.contract("RAMExchange", [token, rateWeiPerToken], {
    value: initialLiquidityWei,
    after: [factory],
  });

  m.call(token, "setTrustedFactory", [factory], { after: [exchange] });

  const template = m.staticCall(factory, "template");
  const classroomImplementation = m.contractAt("Classroom", template, {
    id: "ClassroomImplementation",
  });

  return { token, factory, exchange, classroomImplementation };
});
