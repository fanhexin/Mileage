using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct WhooshTrainerMultiplierStruct
{
	public float powerMultiplier;

	public float cadenceMultiplier;

	public float speedMultiplier;

	public float gradeMultiplier;

	public override string ToString()
	{
		return $"WhooshTrainerMultiplierStruct - powerMultiplier: {powerMultiplier} | cadenceMultiplier: {cadenceMultiplier} | speedMultiplier: {speedMultiplier} | gradeMultiplier: {gradeMultiplier}";
	}
}
