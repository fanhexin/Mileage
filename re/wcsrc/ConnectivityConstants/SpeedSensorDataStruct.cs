using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct SpeedSensorDataStruct
{
	public int deltaRevolution;

	public float deltaTime;
}
